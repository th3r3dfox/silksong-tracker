# Instructions for AI Agents

This page is for [AI agents](https://agents.md/).

- Read [the main README.md](README.md) file.
- Read [the technical documentation](docs/overview.md) for the project.
- Run `npm run lint` after every change to ensure that you adhere to the project's standards.
- Run `npm run format` to automatically format all files with Prettier and ESLint.
- Only include a code comment if it is explaining complicated code or is otherwise not obvious from the actual code itself.
- Do not include emojis in your code output.
- When a change is finished and `npm run lint` passes, commit it and push it directly to the `main` branch, unless the repository is a fork. Check with `gh repo view --json isFork`. In a fork, commit the change but do not push it.
- After pushing to `main`, give the user the GitHub link of each pushed commit (e.g. `https://github.com/<owner>/<repo>/commit/<full-sha>`).
