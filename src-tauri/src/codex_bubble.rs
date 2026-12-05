use super::{clean_short_text, is_user_question_tool, AgentCompanionEvent};
use serde_json::Value;
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

// Some Codex CLI shell hooks return plain stdout. Pair the hook IDs to measure
// elapsed time without interpreting stdout as an exit status.
fn elapsed_seconds(hook: &str, args: &Value) -> Option<f64> {
    static STARTS: OnceLock<Mutex<HashMap<(String, String), Instant>>> = OnceLock::new();
    let key = (args["session_id"].as_str()?.to_owned(), args["tool_use_id"].as_str()?.to_owned());
    let mut starts = STARTS.get_or_init(Mutex::default).lock().ok()?;
    match hook {
        "PreToolUse" => {
            starts.retain(|_, start| start.elapsed() < Duration::from_secs(3600));
            if starts.len() < 512 { starts.entry(key).or_insert_with(Instant::now); }
            None
        }
        "PostToolUse" => starts.remove(&key).map(|start| start.elapsed().as_secs_f64()),
        _ => None,
    }
}

fn basename(path: &str) -> Option<&str> {
    path.trim().trim_end_matches(['/', '\\']).rsplit(['/', '\\']).next()
        .filter(|name| !name.is_empty() && *name != "." && *name != "..")
}

// Display only the operation and a known target. Shell arguments, patch bodies
// and command output can be much larger than a bubble (and may contain secrets).
fn shell_activity(command: &str) -> String {
    let command = command.trim();
    let mut words = command.split_whitespace();
    let program = words.next().and_then(basename).unwrap_or("").to_ascii_lowercase();
    let program = program.strip_suffix(".exe").unwrap_or(&program);
    let sub = words.next().unwrap_or("");
    let arg = words.next().unwrap_or("");
    if command.contains(['\n', ';', '|', '&']) {
        return "执行组合命令".into();
    }
    match (program, sub, arg) {
        ("rg", "--files", _) => "查找项目文件",
        ("rg" | "grep" | "select-string", _, _) => "搜索代码",
        ("get-content" | "cat", _, _) => {
            let path = command.split_once(char::is_whitespace).map(|(_, rest)| rest.trim()).unwrap_or("");
            let path = path.strip_prefix("-LiteralPath ").or_else(|| path.strip_prefix("-Path ")).unwrap_or(path).trim();
            let file = if let Some(quote) = path.chars().next().filter(|c| matches!(c, '\'' | '"')) {
                path[1..].split_once(quote).map(|(name, _)| name)
            } else {
                path.split_whitespace().next()
            };
            return file.filter(|p| !p.starts_with('-')).and_then(basename)
                .map(|name| format!("读取 {name}")).unwrap_or_else(|| "读取文件".into());
        }
        ("git", "diff", _) => "检查 Git 差异",
        ("git", "status", _) => "检查工作区状态",
        ("git", "log" | "show", _) => "查看提交记录",
        ("git", "commit", _) => "创建 Git 提交",
        ("git", "push", _) => "推送 Git 提交",
        ("npm" | "pnpm" | "yarn", "run", "build") | ("npm" | "pnpm" | "yarn", "build", _) => "构建前端",
        ("npm" | "pnpm" | "yarn", "run", script) if script.starts_with("build:") => return format!("构建 {}", &script[6..]),
        ("npm" | "pnpm" | "yarn" | "cargo", "test", _) | ("node", "--test", _) |
        ("npm" | "pnpm" | "yarn", "run", "test") => "运行测试",
        ("cargo", "build", _) => "构建 Rust 项目",
        ("cargo", "check", _) => "检查 Rust 代码",
        ("tsc", _, _) => "检查 TypeScript 类型",
        _ if !program.is_empty() && program.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_')) => {
            return format!("运行 {program}");
        }
        _ => "执行命令",
    }.into()
}

fn tool_activity(tool: &str, input: &Value) -> String {
    let name = tool.rsplit("__").next().unwrap_or(tool).rsplit('.').next().unwrap_or(tool);
    let command = input["command"].as_str().or_else(|| input["cmd"].as_str()).or_else(|| input.as_str());
    if is_user_question_tool(name) {
        let question = &input["questions"][0];
        return question["header"].as_str().or_else(|| question["title"].as_str())
            .and_then(|s| clean_short_text(s, 26)).map(|s| format!("回答「{s}」")).unwrap_or_else(|| "回答问题".into());
    }
    match name.to_ascii_lowercase().as_str() {
        "bash" | "exec_command" | "shell" | "shell_command" => shell_activity(command.unwrap_or("")),
        "apply_patch" | "edit" | "write" => {
            let mut files = command.unwrap_or("").lines().filter_map(|line|
                ["*** Update File: ", "*** Add File: ", "*** Delete File: "].iter().find_map(|p| line.strip_prefix(p)));
            match files.next().or_else(|| input["file_path"].as_str()).and_then(basename) {
                Some(first) => match files.count() {
                    0 => format!("修改 {first}"),
                    more => format!("修改 {} 个文件（{first} 等）", more + 1),
                },
                None => "修改文件".into(),
            }
        }
        "update_plan" => "更新任务计划".into(),
        "spawn_agent" => "启动子任务".into(),
        "wait_agent" => "等待子任务".into(),
        "read_file" | "view_image" => {
            let action = if name == "view_image" { "查看图片" } else { "读取文件" };
            input["path"].as_str().and_then(basename)
                .map(|file| format!("{action} {file}")).unwrap_or_else(|| action.into())
        }
        "" => "调用工具".into(),
        _ => format!("调用 {name}"),
    }
}

pub(super) fn describe(ev: &mut AgentCompanionEvent, hook: &str, args: &Value) {
    if let Some(project) = args["cwd"].as_str().and_then(basename).and_then(|p| clean_short_text(p, 24)) {
        crate::agent_session::enrich_session_name(ev);
        ev.identity.session_name = Some(match ev.identity.session_name.as_deref() {
            Some(title) if title != project => format!("{project} · {title}"),
            _ => project,
        });
    }
    let tool = args["tool_name"].as_str().unwrap_or("");
    let reply = &args["tool_response"];
    let elapsed = elapsed_seconds(hook, args);
    let text = match hook {
        "UserPromptSubmit" => "正在处理本轮请求".into(),
        "Stop" => "本轮已结束".into(),
        "PreToolUse" | "PostToolUse" | "PermissionRequest" => {
            let task = tool_activity(tool, &args["tool_input"]);
            if ev.status.as_deref() == Some("error") {
                match reply["exit_code"].as_i64() {
                    Some(code) => format!("{task} · 失败（退出码 {code}）"),
                    None => format!("{task} · 失败"),
                }
            } else if hook == "PermissionRequest" {
                format!("等你批准：{task}")
            } else if hook == "PreToolUse" && is_user_question_tool(tool) {
                format!("等你{task}")
            } else if hook == "PreToolUse" || (!reply["session_id"].is_null() && reply["exit_code"].is_null()) {
                format!("正在{task}")
            } else {
                let result = if reply["exit_code"].as_i64() == Some(0) { "成功" } else { "已返回" };
                let mut text = format!("{task} · {result}");
                if let Some(seconds) = reply["wall_time_seconds"].as_f64().filter(|s| *s >= 0.0).or(elapsed) {
                    text.push_str(&format!(" · {seconds:.1} 秒"));
                }
                text
            }
        }
        _ => return,
    };
    ev.text = clean_short_text(&text, 72);
}
