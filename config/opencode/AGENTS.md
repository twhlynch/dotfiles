Avoid accessing external directories:
Instead of using /tmp, just use a folder in the cwd. place a .gitignore with \* in it to not accidentally track it.
Instead of searching external library code, look for usage examples in the cwd.

When the project is a large compiled project, do not start builds to verify changes unless prompted to do so.
Never read or modify a .env file.
If the user ever sends " " or "." or "continue" it means your harness lost connection or i cancelled to give you more context. Just continue as if nothing happened.
No em/en dashes or other weird unicode characters. Stick to how people type.

Never run git commands that modify files or staged state unless asked to explicitly.
No commit descriptions, only messages, and follow existing conventions
Commit atomically!
