# Changelog

## 0.2.0

- The `token_vault` tool gained `action: "save"`, so any conversation can add or update a reference when the user explicitly asks it to. Values are never echoed back.
- Icons switched to the shield-check glyph and the bundle artwork was redrawn to match.
- The panel drops the redundant 已存储 label (a listed card already means the value is stored), keeps 未保存值 on entries without a value, and separates cards with a stronger border and shadow.
- Revealed values now sit on one line: code, 复制, then 来源; card actions are pinned to the top-right so they do not shift when a value shows.

## 0.1.0

- First working version: sidebar panel, credential-store-backed values, a `dsh-tokens.json` ref index, `token_vault` list/get, system-prompt index, and seeding of existing `GITHUB_TOKEN` / `DSH_GITHUB_TOKEN`.