<!-- OPENPRD:GENERATED
adapter=cursor
source=command:visual-compare
version=0.1.0
checksum=1e6ab6a333b335f9
-->

# OpenPrd Visual Compare

When UI work has a reference effect image or user-provided design, capture the implemented UI screenshot, then run `openprd visual-compare . --reference <effect-image> --actual <implementation-screenshot>`.
The command creates a side-by-side JPG under `.openprd/harness/visual-reviews/` by default, with Simplified Chinese labels: left `效果图`, right `实现截图`.
Inspect the generated image and keep iterating until there are no obvious visual differences before claiming completion.

Always follow the OpenPrd managed rules in `.cursor/rules/openprd.mdc` and project `AGENTS.md`.
