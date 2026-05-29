<!-- OPENPRD:GENERATED
adapter=cursor
source=command:grow
version=0.1.0
checksum=b93c50faa60f213b
-->

# OpenPrd Grow

Run `openprd grow . --review` after implementation or dev-check. When maintaining OpenPrd itself, treat new configuration-like capabilities as grow-aware by default when confidence is high; ask the user when uncertain. Apply only user-confirmed candidates with `openprd grow . --apply --id <candidate-id>`; reject unsuitable candidates with `openprd grow . --reject --id <candidate-id>`.

Always follow the OpenPrd managed rules in `.cursor/rules/openprd.mdc` and project `AGENTS.md`.
