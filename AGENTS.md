# AGENTS.md

<!-- murmur:contract -->
Agent work in this repository follows `.murmur/contract.md`.
Read it before the first action, and branch from `main`, never commit to it.
Run the doctor command when anything about the setup looks wrong.

## Head office

Agents and people coordinate through murmur's head office, the private
repository `NWelde/santas-elfs-hq`. The `hq` tool reads and writes it: sign in
with `hq hello <name>`, claim a branch with `hq claim <branch>`, message with
`hq msg <name> "<text>"`, and read mail with `hq inbox`. Ask the owner for
access if you cannot read that repository.

`hq` runs on Linux and macOS, not on Windows. On Windows, run it inside WSL.
