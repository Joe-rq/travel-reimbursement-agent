<!-- OPENPRD:GENERATED
adapter=claude
source=command:grow
version=0.1.0
checksum=9495f2ae194135cb
-->

# OpenPrd Grow

Run `openprd grow . --review` after implementation or dev-check. When maintaining OpenPrd itself, treat new configuration-like capabilities as grow-aware by default when confidence is high; ask the user when uncertain. Apply only user-confirmed candidates with `openprd grow . --apply --id <candidate-id>`; reject unsuitable candidates with `openprd grow . --reject --id <candidate-id>`.

Always rebuild state from `.openprd/` before acting.
