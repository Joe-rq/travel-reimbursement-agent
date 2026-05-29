<!-- OPENPRD:GENERATED
adapter=cursor
source=command:verify
version=0.1.0
checksum=bcf5519b0c06d24b
-->

# OpenPrd Verify

Run `openprd run . --verify`. It verifies standards, workspace validation, the currently focused change structure (not just the global active change), and active discovery state, then reports `taskReady` separately from `workspaceReady`.

Always follow the OpenPrd managed rules in `.cursor/rules/openprd.mdc` and project `AGENTS.md`.
