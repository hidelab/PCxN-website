# Changelog

All notable changes to **PCxN Explore** are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Changed
- Reorganized the repository to the Hide Lab web-tool standard: `explore-site/` -> `web/`, ETL scripts -> `pipeline/`, `data/` split into `inputs/` and `outputs/`, `scripts/` reserved for operational tasks.
- Added Makefile (`setup`, `smoke`, `test`, `build`, `serve`), tests, CI and a GitHub Pages deploy workflow.
- UI change history moved to `docs/design/explore_ui_changes.md`.
- Deploy workflow publishes `web/` at both the site root and the legacy `/explore-site/` path, so existing links keep working.
