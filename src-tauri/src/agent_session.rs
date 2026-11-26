use crate::mcp::AgentCompanionEvent;
use rusqlite::{Connection, OpenFlags};
use std::path::{Path, PathBuf};
use std::time::Duration;

fn clean_name(name: &str) -> Option<String> {
    let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
    if name.is_empty() { None } else { Some(name.chars().take(120).collect()) }
}

fn codex_home() -> Option<PathBuf> {
    if let Some(home) = std::env::var_os("CODEX_HOME").filter(|s| !s.is_empty()) {
        return Some(PathBuf::from(home));
    }
    std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" })
        .map(|home| PathBuf::from(home).join(".codex"))
}

fn state_database(home: &Path) -> Option<PathBuf> {
    // Codex versions its local schema. Do not hardcode the currently installed version.
    std::fs::read_dir(home).ok()?.filter_map(Result::ok).filter_map(|entry| {
        let name = entry.file_name();
        let version = name.to_str()?.strip_prefix("state_")?.strip_suffix(".sqlite")?
            .parse::<u32>().ok()?;
        Some((version, entry.path()))
    }).max_by_key(|(version, _)| *version).map(|(_, path)| path)
}

fn read_name(database: &Path, session_id: &str) -> Option<String> {
    let conn = Connection::open_with_flags(database, OpenFlags::SQLITE_OPEN_READ_ONLY).ok()?;
    conn.busy_timeout(Duration::from_millis(20)).ok()?;
    // Older schemas have only title; name is the renamed/display title on newer clients.
    for sql in ["SELECT name FROM threads WHERE id = ?1", "SELECT title FROM threads WHERE id = ?1"] {
        let value = conn.query_row(sql, [session_id], |row| row.get::<_, Option<String>>(0));
        if let Ok(Some(name)) = value {
            if let Some(name) = clean_name(&name) { return Some(name); }
        }
    }
    None
}

pub(crate) fn enrich_session_name(event: &mut AgentCompanionEvent) {
    event.identity.session_name = event.identity.session_name.as_deref().and_then(clean_name);
    if event.identity.session_name.is_some() { return; }
    let source = event.source.as_deref().unwrap_or("").trim().to_ascii_lowercase();
    if !matches!(source.as_str(), "codex" | "codex cli" | "openai codex") { return; }
    let Some(session_id) = event.identity.session_id.as_deref().filter(|id| !id.is_empty()) else { return; };
    let Some(database) = codex_home().and_then(|home| state_database(&home)) else { return; };
    // Read only this session's display metadata, never messages or transcript content.
    event.identity.session_name = read_name(&database, session_id);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn local_names_use_renames_and_fall_back_to_legacy_titles() {
        let path = std::env::temp_dir().join(format!("kurocat-session-name-{}-{}.sqlite",
            std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        let conn = Connection::open(&path).unwrap();
        conn.execute_batch("CREATE TABLE threads (id TEXT PRIMARY KEY, title TEXT, name TEXT);
            INSERT INTO threads VALUES ('a', 'original', 'renamed'), ('b', 'fallback', '  ');").unwrap();
        assert_eq!(read_name(&path, "a").as_deref(), Some("renamed"));
        assert_eq!(read_name(&path, "b").as_deref(), Some("fallback"));
        assert_eq!(read_name(&path, "unknown"), None);
        assert_eq!(read_name(&path, "a' OR 1=1 --"), None);
        conn.execute("UPDATE threads SET name = 'new name' WHERE id = 'a'", []).unwrap();
        assert_eq!(read_name(&path, "a").as_deref(), Some("new name"));
        conn.execute_batch("ALTER TABLE threads DROP COLUMN name;").unwrap();
        assert_eq!(read_name(&path, "a").as_deref(), Some("original"));
        drop(conn);
        std::fs::remove_file(&path).unwrap();
        assert_eq!(read_name(&path, "a"), None);
        assert!(!path.exists(), "Lookup must never create a missing database");
    }

    #[test]
    fn explicit_names_survive_wire_roundtrip_and_unnamed_agents_remain_compatible() {
        for field in ["sessionName", "session_name", "sessionTitle", "thread_name"] {
            let mut raw = serde_json::json!({"kind":"status", "source":"Claude", "sessionId":"a"});
            raw[field] = serde_json::json!("  Review\n changes  ");
            let mut event: AgentCompanionEvent = serde_json::from_value(raw).unwrap();
            enrich_session_name(&mut event);
            assert_eq!(serde_json::to_value(&event).unwrap()["sessionName"], "Review changes");
        }
        let mut event: AgentCompanionEvent = serde_json::from_value(
            serde_json::json!({"kind":"status", "source":"Unknown", "sessionId":"a"})).unwrap();
        enrich_session_name(&mut event);
        assert!(event.identity.session_name.is_none());
        assert_eq!(clean_name(&"名".repeat(130)).unwrap().chars().count(), 120);
    }
}
