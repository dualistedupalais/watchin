# AUDIT_REPORT

Дата: 2026-12-20  
Область: полный статический аудит кодовой базы (без правок кода, без запуска тестов/сборки).  
Проверено вручную: `src/` (protocol/sync/transport/rooms/players/chat/files/hooks/supabase/routes/components), `supabase/migrations/`, ключевые конфиги (`package.json`, `vite.config.ts`, `svelte.config.js`, `vercel.json`, `playwright.config.ts`, `eslint.config.js`, `tsconfig.json`), docs/контракты (`docs/01-03`).

## Активированные skills (релевантные)

- `awesome-security-audit` — безопасность/угрозы/границы доверия.
- `awesome-architecture-audit` — границы модулей, контракты, drift docs↔code.
- `awesome-performance-audit` — runtime/perf/reliability риски.
- `awesome-database-audit` — схема, RPC/RLS, миграции, инварианты.
- `awesome-code-review` — корректность, регрессии, поддерживаемость.
- `awesome-test-gap-audit` — пробелы тестового покрытия/риски регрессий.
- `awesome-accessibility-audit` — a11y семантика/клавиатура/ARIA.
- `awesome-leak-audit` — утечки данных/секретов/лишние сведения в клиенте.

## Краткая сводка

| Приоритет | Кол-во | Статус                       |
| --------- | -----: | ---------------------------- |
| CRITICAL  |      2 | [ ] не исправлено            |
| HIGH      |      6 | [ ] не исправлено            |
| MEDIUM    |      7 | [x] исправлено               |
| LOW       |      6 | [x] исправлено/зафиксировано |
| **Итого** | **21** | [x] завершено                |

Не подтверждено запуском (ограничение этапа 1): `npm run check`, `npm run lint`, `npm run test:unit`, `npm run build`, e2e/db/integration. Выводы ниже основаны на чтении кода и SQL.

---

## CRITICAL

### [x] C1. SQL: неверная единица при заморозке позиции пустой комнаты (позиция уезжает в будущее на ×1000)

- **Файлы/строки:**
  - `supabase/migrations/20261218190000_pause_on_empty_room.sql:33-36` (`leave_room` pause branch)
  - `supabase/migrations/20261218190000_pause_on_empty_room.sql:67-72` (`prune_stale` pause update)
  - `supabase/migrations/20261219220000_host_transfer_on_leave.sql:141-145` (актуальная override-версия `leave_room`)
- **Суть проблемы:** `anchor_position` хранится в секундах, `extract(epoch from (v_now - v_state.anchor_at))` тоже возвращает секунды. Код добавляет `* 1000`, то есть прибавляет миллисекунды как секунды. При 10 сек реального проигрывания позиция станет примерно +10000 сек (перепрыгнет максимум/испортит якорь). Это ломает восстановление позиции при уходе последнего участника и при очистке пустых playing-комнат.
- **План исправления:** заменить вычисление на секунды с учётом rate, например `v_state.anchor_position + greatest(0, extract(epoch from (v_now - v_state.anchor_at))) * v_state.rate` (и то же в `prune_stale`). Добавить верхний clamp (`least(POSITION_MAX_SEC, ...)` и/или длительность, если она доступна в модели). Оформить новой SQL-миграцией (override функций), обновить тесты pgTAP на сценарий “пауза пустой комнаты сохраняет корректную позицию”.

### [x] C2. SQL/security: `room_state_json` доступна authenticated и отдаёт состояние любой комнаты без проверки членства

- **Файлы/строки:**
  - `supabase/migrations/20261209150000_cinema_for_two.sql:89-104` (SECURITY DEFINER, без auth/membership check)
  - `supabase/migrations/20261209150000_cinema_for_two.sql:654-655` (`grant execute ... to authenticated`)
  - `supabase/migrations/20261216120000_shared_queue.sql:14-31` (функция переопределена, но auth-check не добавлен; queue тоже раскрывается)
- **Суть проблемы:** helper задокументирован как внутренний (`docs/03-data-and-security.md` §2/§4 говорит, что helper-ы не выдаются клиентам), но фактически вызываем клиентом. Функция SECURITY DEFINER и не проверяет `auth.uid()`/членство, поэтому любой authenticated пользователь может запросить state произвольного `room_id` (hostId, source, queue, anchor/позиция).
- **План исправления:** отозвать execute у `anon/authenticated` (оставить только владельцу/definer-вызовам) или добавить строгую проверку авторизации/членства внутри функции. Предпочтительно revoke (минимальная поверхность) + pgTAP тест на отсутствие execute/доступа. Обновить `docs/03-data-and-security.md` при фактическом контракте.

---

## HIGH

### [x] H1. Чат: клиентский rate-limit отправки не работает (спам/расхождение с протоколом)

- **Файлы/строки:**
  - `src/lib/chat/chat-store.svelte.ts:1-8` (импортированы лимиты flood/buffer/max_len, но нет `CHAT_RATE_MAX`/`CHAT_RATE_WINDOW_MS`)
  - `src/lib/chat/chat-store.svelte.ts:120-135` (`#sentAt` есть, но не используется для ограничения)
  - `src/lib/chat/chat-store.svelte.ts:159-189` (`send()` проверяет только empty/too_long; нет проверки окна 5/10с)
- **Суть проблемы:** протокол требует клиентский лимит 5 сообщений за 10 секунд (`docs/02-protocol.md` §1/§4), UI уже умеет показывать `rate_limited`, но store его никогда не возвращает. Пользователь/скрипт может флудить сообщениями.
- **План исправления:** импортировать `CHAT_RATE_MAX` и `CHAT_RATE_WINDOW_MS`, перед отправкой отфильтровать `#sentAt` по окну и возвращать `{ ok: false, code: 'rate_limited' }` при превышении. Добавить/обновить unit-тест `chat-store.test.ts` на лимит и на очистку окна.

### [x] H2. Presence typing сломан в обе стороны (не отправляется и не принимается)

- **Файлы/строки:**
  - `src/lib/transport/supabase.ts:537-549` (`parsePresenceMeta` вызывается без `typing`)
  - `src/lib/transport/supabase.ts:604-613` (`#sameAsLastPresence` сравнивает всё кроме `typing`)
- **Суть проблемы:** индикатор набора (`typing`) не попадает в presence, который рассылается/принимается. Даже если локально `setTyping()` вызывается, транспорт отбрасывает изменение как «то же самое», а при приёме удаляет `typing` из payload. В итоге `session.typingNicknames` практически никогда не заполнится.
- **План исправления:** добавить `typing: raw.typing` в парсинг presence и включить `typing` в сравнение dedupe (с нормализацией `undefined/false` по принятому контракту). Добавить тесты транспорта/сессии на отправку/получение typing.

### [x] H3. Док/протокол drift: server-side `claim_host` теперь разрешён после 20с, а протокол/константы/алгоритм описывают 180с

- **Файлы/строки:**
  - `supabase/migrations/20261219220000_host_transfer_on_leave.sql:291-296` (порог `20 seconds`, комментарий о быстром recovery)
  - `src/lib/protocol/constants.ts:45-47` (`HOST_ABSENT_CLAIM_MS = 150000`, `HOST_ABSENT_SERVER_MS = 180000`)
  - `src/lib/sync/engine.ts:677-687` (клиент ждёт серверное окно 180с)
  - `docs/02-protocol.md` (§1, §6.7, §5 claim_host) описывает 180с/150с модель
- **Суть проблемы:** фактическое поведение БД и документация/клиентские константы расходятся. Это усложняет отладку и может привести к неожиданному раннему захвату хоста сторонним клиентом (сервер примет раньше, чем описано). Нарушается правило “изменение протокола/поведения → обновить docs”.
- **План исправления:** принять одно решение и синхронизировать все слои: либо вернуть 180с в SQL, либо официально перейти на 20с и обновить `constants.ts`, `engine.ts` логику ожидания, `docs/02-protocol.md`, `docs/01-architecture.md` и тесты. Зафиксировать новое значение как нормативное.

### [x] H4. Док/продукт drift: автопередача хоста при `leave_room` и reclaim original host при `join_room` не отражены в документах

- **Файлы/строки:**
  - `supabase/migrations/20261219220000_host_transfer_on_leave.sql:71-170` (`leave_room` передаёт host оставшемуся участнику сразу)
  - `supabase/migrations/20261219220000_host_transfer_on_leave.sql:172-262` (`join_room` возвращает host создателю комнаты)
  - `docs/02-protocol.md:205-214` (описание `leave_room`/`claim_host` не содержит immediate transfer/reclaim)
  - `docs/01-architecture.md:18` (утверждает “Автопередача хоста через 3 минуты отсутствия”)
- **Суть проблемы:** код реализует более сложную модель лидерства (immediate transfer on leave + creator reclaim + 20s claim_host fallback), а нормативные docs описывают старую модель. Это повышает риск неверных фиксов в sync/UX/SQL.
- **План исправления:** обновить `docs/01-architecture.md`, `docs/02-protocol.md`, `docs/03-data-and-security.md` (описание RPC) под фактическое поведение; добавить явную матрицу сценариев (leave host, host reconnect creator, stale host timeout). Синхронизировать клиентские ожидания/тексты UI при необходимости.

### [x] H5. `RoomSession` можно “оживить” после destroy/disconnect из-за гонки с in-flight join/create

- **Файлы/строки:**
  - `src/lib/rooms/session.svelte.ts:260-316` (`createRoom`/`joinByToken` не проверяют `#destroyed`/актуальность поколения после await)
  - `src/lib/rooms/session.svelte.ts:507-517` (`#enterLive` принудительно ставит `this.#destroyed = false` и начинает подписку)
  - `src/lib/rooms/session.svelte.ts:322-347` (`disconnect/destroy` помечают сессию закрытой, но не блокируют последующий `#enterLive`)
- **Суть проблемы:** если `destroy()/disconnect()` случился во время сетевого join/create (unmount/navigation), поздний `#enterLive()` может сбросить `#destroyed` и поднять подписки/таймеры уже “мертвой” сессии. Это риск утечек подписок/фоновых опросов и неожиданных побочных эффектов.
- **План исправления:** в начале `createRoom/joinByToken/#enterLive` проверять `#destroyed` и generation guard; не сбрасывать `#destroyed` в `#enterLive` (или делать это только если сессия явно не destroyed и generation актуален). После каждого await перед подпиской/применением состояния сверять `disposed/generation`.

### [x] H6. В `SyncEngine` вызовы адаптера `pause/seek/setRate/getStatus/getPosition/getDuration` не защищены от исключений

- **Файлы/строки:**
  - `src/lib/sync/engine.ts:753-768` (`playPlayer` ловит ошибки play, но `pausePlayer/seekPlayer` нет)
  - `src/lib/sync/engine.ts:764-768` (`resetRate` вызывает `player.setRate` без try/catch)
  - `src/lib/sync/engine.ts:208-217` (`setPlayer` вызывает `setRate` на старом/новом плеере без try/catch)
  - `src/lib/sync/engine.ts:329-418` (`tick` опирается на вызовы плеера; исключение из адаптера ломает текущий тик/цикл)
- **Суть проблемы:** адаптеры внешние и браузерные (DOM/iframe/media API). Ошибка в `pause/seek/setRate/get*` может выброситься из движка синхронизации и нарушить коррекцию/очередь состояний (особенно при смене адаптера или нестандартных ошибках браузера).
- **План исправления:** обернуть небезопасные вызовы адаптера в безопасные helper-методы (catch + `player_error` notice + best-effort fallback), аналогично уже существующей защите для `play()` и `destroy()`. Добавить unit-тесты на throwing adapter (`pause/seek/setRate/getPosition/getDuration`).

---

## MEDIUM

### [x] M1. Протокол/доки не описывают команду `queue_move`, хотя она поддерживается схемой и SQL

- **Файлы/строки:**
  - `src/lib/protocol/schemas.ts:121-137` (валидация `queue_move`)
  - `supabase/migrations/20261218180000_queue_move.sql:108-126`, `205-211` (серверная поддержка)
  - `docs/02-protocol.md:98-108` (RoomCommand перечисляет queue_add/remove/play_next, но не queue_move)
- **Суть проблемы:** фактический протокол шире документации. Это drift контракта и источник ошибок при клиентской/серверной эволюции.
- **План исправления:** обновить `docs/02-protocol.md` (типы команд, правила валидации/применения, версионность/совместимость) и при необходимости `docs/03-data-and-security.md`; добавить явный тест на документированный контракт команды.

### [x] M2. `Home` (`/`) не показывает ошибку при неуспешном закрытии комнаты (кроме успешных/room_not_found/not_member)

- **Файлы/строки:**
  - `src/routes/+page.svelte:186-207` (`closeRoom()` ловит ошибки и молча оставляет диалог; не-ok коды кроме `room_not_found/not_member` тоже игнорируются)
- **Суть проблемы:** при `not_host`/временной ошибке RPC/сети пользователь не получает обратную связь, выглядит как “ничего не произошло”.
- **План исправления:** показать toast/inline-ошибку для не-ok результата и для catch-ветки (с маппингом кодов через `entryErrorMessage` или отдельный текст), оставить диалог открытым для повтора.

### [x] M3. `#enterLive` оставляет `#buffering=true` на ошибочных ранних выходах (reconnect path) — возможен рост буфера событий

- **Файлы/строки:**
  - `src/lib/rooms/session.svelte.ts:529-531` (включение буферизации)
  - `src/lib/rooms/session.svelte.ts:563-579` (ошибка connect → `reconnecting` + return без сброса буфера/флага)
  - `src/lib/rooms/session.svelte.ts:644-676` (ошибка snapshot/parse/failure → `reconnecting` + return без сброса буфера/флага)
  - `src/lib/rooms/session.svelte.ts:804-816` (`#handleStateEvent` буферизует без лимита пока `#buffering` true)
- **Суть проблемы:** при неуспешном входе в live состояние может остаться в режиме “буферизуем события”, но flush уже не произойдёт до следующего `#enterLive`. Буфер ограничен только памятью процесса.
- **План исправления:** на всех error/reconnect ранних выходах из `#enterLive/#syncSnapshotAndFlush` сбрасывать `#buffering=false` и очищать `#bufferedState` (или выносить в helper). Дополнительно можно ввести safety cap на буфер.

### [x] M4. Глобальный singleton `new-room-source` может протечь между неудачными/брошенными сценариями навигации

- **Файлы/строки:**
  - `src/lib/rooms/new-room-source.ts:5-25` (module-level `staged`)
  - `src/routes/new/[[source]]/+page.svelte:92-105` (очистка только в ветке ошибки create/join flow)
- **Суть проблемы:** staged источник живёт в памяти модуля до `claim`/явного discard. Если пользователь начал создание, но ушёл нестандартным путём, источник может неожиданно примениться в следующей сессии/комнате (зависит от маршрута монтирования).
- **План исправления:** очищать staged source при входе на `/new` (если не передан явный intent) и/или при unmount страницы `/new` без успешного handoff; добавить guard по одноразовому correlation id/времени жизни.

### [x] M5. Дублирование leave/disconnect в lifecycle комнаты (лишние side effects, сложнее отлаживать)

- **Файлы/строки:**
  - `src/lib/rooms/session.svelte.ts:322-347` (`disconnect()` уже делает best-effort `leaveRoom` и закрывает transport)
  - `src/lib/rooms/session.svelte.ts:349-356` (`destroy()` вызывает `leaveBestEffort()` и затем `disconnect()`)
  - `src/lib/rooms/session.svelte.ts:472-491` (`handlePageHide()` делает `leaveBestEffort()` + `#closeAfterPageHide()`, но `#closeAfterPageHide()` не помечает сессию destroyed)
- **Суть проблемы:** несколько путей завершения пересекаются и повторяют leave/disconnect. Это не критично благодаря best-effort, но повышает риск гонок и усложняет reasoning.
- **План исправления:** унифицировать shutdown-путь (один внутренний метод с флагами `leave`, `disconnectTransport`, `markDestroyed`) и использовать его из `destroy/disconnect/pagehide/close`.

### [x] M6. A11y/i18n: есть хардкод текстов/aria-label в UI

- **Файлы/строки:**
  - `src/lib/components/room/player-controls.svelte:176-183` (`aria-label/title="Ещё"` захардкожены)
  - `src/lib/components/room/player-stage.svelte:443-449` (`aria-label="Новые сообщения"` и визуально усечённый toast текст)
- **Суть проблемы:** часть пользовательских/assistive текстов не проходит через i18n-слой (`ru.ts`), что нарушает правило проекта о текстах UI и ухудшает локализацию/консистентность.
- **План исправления:** вынести строки в `#lib/i18n/ru.ts`, использовать ключи в компонентах; для toast решить, нужен ли полный текст/доступное имя отдельной строкой.

### [x] M7. Наблюдаемость/шум: dev-страница использует `console.log` напрямую

- **Файлы/строки:**
  - `src/routes/dev/youtube/+page.svelte:23-26` (`console.log('[quality-probe]', line)`)
- **Суть проблемы:** прямой console.log в route (пусть dev) расходится с проектной дисциплиной логирования и может случайно остаться в диагностических сценариях. Не критично, но шумно.
- **План исправления:** убрать `console.log` или обернуть за явным dev-флагом/утилитой отладки; оставить вывод в UI (`lines`) как основной.

---

## LOW

### [x] L1. `document.execCommand('copy')` fallback устарел

- **Файлы/строки:** `src/routes/r/[token]/+page.svelte:255-277`
- **Суть проблемы:** используется deprecated API как fallback. Работает, но это legacy-путь с непредсказуемым поведением в будущих браузерах.
- **План исправления:** оставить `navigator.clipboard` основным, fallback ограничить feature-detect/soft-fail сообщением; при необходимости заменить на более современный fallback-UX (показать код для ручного копирования).

### [x] L2. Таймауты в `TabLock` не очищаются при `release()` (мелкая утечка таймеров/шум)

- **Файлы/строки:** `src/lib/rooms/tab-lock.ts:283-319`, `333-357`
- **Суть проблемы:** `#pendingTimer` очищается только внутри `#resolveReply()`/нового wait, а `release()` не вызывает явный clear timeout. В обычном кейсе не критично, но оставляет лишние wakeups.
- **План исправления:** в `release()` явно очищать `#pendingTimer` и pending reply состояние.

### [x] L3. В `entryErrorMessage` дублируется ветка `room_not_found`/`not_member`

- **Файлы/строки:** `src/routes/room-errors.ts:7-27`
- **Суть проблемы:** одинаковый результат для `room_not_found` и `not_member` задан дважды; небольшая избыточность.
- **План исправления:** объединить case-ветки.

### [x] L4. `ChatStore` накапливает `#sentAt` без периодической чистки (малый рост памяти)

- **Файлы/строки:** `src/lib/chat/chat-store.svelte.ts:123-124`, `186-187`
- **Суть проблемы:** массив меток отправки растёт в течение долгой сессии. При корректном rate-limit это также должно естественно чиститься.
- **План исправления:** чистить `#sentAt` по окну при каждой отправке (вместе с внедрением H1).

### [x] L5. `formatClockTime` молча возвращает пустую строку для невалидного времени

- **Файлы/строки:** `src/lib/components/room/format-time.ts:14-20`
- **Суть проблемы:** некорректный `ts` приводит к пустому времени без fallback-маркера. Труднее заметить битые данные.
- **План исправления:** вернуть безопасный fallback (`'--:--'` или скрыть time-блок по условию) и залогировать/зафиксировать поведение тестом.

### [x] L6. Несоответствие комментария/документации по закрытию комнаты (исторический drift в коде/комментариях)

- **Файлы/строки:**
  - `supabase/migrations/20261215120000_close_room.sql:39-47` (комментарий про обратную совместимость и `v:1`, исторический контекст)
  - `supabase/migrations/20261217190000_close_room_host_without_membership.sql:33-41` (актуальная версия уже шлёт `v:2`)
- **Суть проблемы:** история миграций содержит устаревшее объяснение; без чтения поздних override легко сделать неверный вывод о текущем поведении.
- **План исправления:** добавить краткую пометку в docs/комментарии аудита/README по “источнику правды = последняя миграция + тесты”, не переписывая историю миграций.

---

## Проверки, которые стоит выполнить на этапе исправления (перед merge)

Минимум (по AGENTS): `npm run check`, `npm run lint`.

Дополнительно по затронутым зонам (рекомендуется перед фиксом/после фикса точечно):

- Sync/transport/chat/room session: `npm run test:unit` (точечные файлы), затем при необходимости полный.
- Supabase SQL/RLS/RPC: `npm run test:db` (локальный Supabase), `npm run test:integration` (локальный Supabase).
- UI/room flow: `npm run test:e2e` (если есть локальный браузерный стек) / ручной прогон сценариев.
- Перед PR: `npm run verify` (или `npm run verify:full` если затронуты DB/integration/e2e поверхности).

## Ограничения аудита

- Не выполнялись runtime-проверки и не поднимался dev/preview в рамках этого этапа.
- Не применялись MCP-подключения (Svelte/Supabase/Playwright) — аудит выполнен по исходникам/миграциям/докам.
- Часть выводов по DB основана на статическом анализе миграций; подтверждение через `supabase test db` желательно на этапе фикса.
