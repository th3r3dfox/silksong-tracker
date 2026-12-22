# Instructions for AI Agents

This page is for [AI agents](https://agents.md/).

- Read [the main README.md](README.md) file.
- Read [the technical documentation](docs/overview.md) for the project.
- The decompiled game code is in `~/repositories/silksong-decomp`. If it is missing, regenerate it with: `ilspycmd -p -o <output-dir> "/mnt/c/Program Files (x86)/Steam/steamapps/common/Hollow Knight Silksong/Hollow Knight Silksong_Data/Managed/Assembly-CSharp.dll"`
- When adding or removing things from the tracker, or fixing bugs, analyze the decompiled game code (and the game's data assets, if needed) to confirm that the request or bug report is actually accurate before making the change. Do not rely on memory for game facts (such as how an item is obtained): confirm them in the decompiled code or search online.
- When you are given a Discord message link (`https://discord.com/channels/<server-id>/<channel-id>/<message-id>`), read the message with the Discord API, using the bot token in the `DISCORD_TOKEN` environment variable: `curl -s -H "Authorization: Bot $DISCORD_TOKEN" https://discord.com/api/v10/channels/<channel-id>/messages/<message-id>`. Never print the token.
- Run `npm run lint` after every change to ensure that you adhere to the project's standards.
- Run `npm test` after every change. If a change to the item data changes the baselines in `src/analysis/__snapshots__`, check that only the expected lines differ after updating them with `npm test -- -u`.
- Run `npm run format` to automatically format all files with Prettier and ESLint.
- Only include a code comment if it is explaining complicated code or is otherwise not obvious from the actual code itself.
- Do not include emojis in your code output.
- When a change is finished and both `npm run lint` and `npm test` pass, commit it and push it directly to the `main` branch.
- After pushing to `main`, give the user the GitHub link of each pushed commit (e.g. `https://github.com/<owner>/<repo>/commit/<full-sha>`).
