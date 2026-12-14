# BetaCat

[简体中文](../../README.md)

키보드와 마우스에 반응하며 AI 코딩 세션별 진행 상황을 보여 주는 투명 데스크톱 고양이입니다.

## V5.2.4_r01

데스크톱이나 OBS에서 ‘솜털’을 선택하면 현재 시각과 베이징의 위도 및 경도로 해와 달의 위치를 계산합니다. 해가 지면 동공이 커지고 키보드와 마우스의 그림자도 달라집니다. 밤에는 데스크톱 고양이 오른쪽 위의 전구를 눌러 조명을 켤 수 있습니다. 해가 뜨면 자동으로 꺼집니다.

| 낮과 밤의 조명 | 기본 3D와 솜털 비교 |
| :---: | :---: |
| [![낮과 밤의 조명](../betacat-daylight.gif)](../betacat-daylight.gif) | [![기본 3D와 솜털 비교](../betacat-fur.gif)](../betacat-fur.gif) |

Codex 상태 표시줄에서 프로젝트와 진행 중인 작업을 확인할 수 있습니다. 클라이언트가 제공하는 경우 결과, 소요 시간, 종료 코드도 표시됩니다. 아래는 예시 세션입니다.

| Codex 작업과 결과 · V5.2.4_r01 | 여러 AI 세션 · V5.1.9_r01 |
| :---: | :---: |
| [![Codex 작업과 결과](../betacat-codex.gif)](../betacat-codex.gif) | [![여러 AI 세션](../betacat-sessions.gif)](../betacat-sessions.gif) |

## V5.1.9_r01 변경 사항

- 각 세션의 이름과 상태를 별도 막대로 표시합니다. 고양이가 앞발로 변경 사항을 가리키고 목록을 쓸어 닫습니다. 자동 타이핑은 따로 켜고 끌 수 있습니다.
- 87키 텐키리스 배열을 추가했습니다. 앞발과 꼬리가 키를 나누어 누르고 낚시할 때는 앞발로 낚싯대와 릴을 잡습니다.
- 데스크톱과 OBS에서 기본 렌더링과 이중 털 렌더링을 전환할 수 있습니다. 카메라는 키보드 너비에 맞춰 구도를 잡습니다.

| 앞발과 꼬리로 87키 입력 | 릴을 감아 물고기 안기 |
| :---: | :---: |
| [![앞발과 꼬리로 87키 입력](../betacat-keyboard.gif)](../betacat-keyboard.gif) | [![릴을 감아 물고기 안기](../betacat-fishing.gif)](../betacat-fishing.gif) |

## KuroCat에서 가져온 기능

피아노 연주, 리듬 모드, 수족관, 커뮤니티 스킬과 스킨, 아랍어 인터페이스를 추가했습니다. 자세한 기능과 기여자 목록은 [KuroCat](https://github.com/qianyiai/KuroCat/blob/9c36c2280d9a8015676aabfae67f3facd1123a65/docs/i18n/README.ko.md)에서 확인하세요.

## 로컬 실행

Node.js, Rust 및 Tauri 2 빌드 환경을 설치한 뒤 `npm ci`와 `npm run tauri:dev`를 실행하세요. 고양이를 우클릭하면 설정이 열립니다. MCP 주소는 `http://127.0.0.1:27420/mcp`입니다.

`npm run dev`를 실행하고 [미리 보기](http://localhost:1420/preview/fur.html)에서 털을 비교하거나 장소와 시각을 바꾸고 동작을 다시 재생할 수 있습니다.

[털 미리 보기](../betacat-preview.gif) · [V5.1.9_r01](../betacat-v5.1.9-r01-demo.gif)

원본 프로젝트 · [KuroCat](https://github.com/qianyiai/KuroCat) · [MIT](../../LICENSE)
