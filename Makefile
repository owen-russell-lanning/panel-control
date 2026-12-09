.PHONY: run debug

run:
	npm start

ifeq ($(OS),Windows_NT)
debug:
	powershell -NoProfile -File scripts\debug-windows.ps1
else
debug:
	PANEL_DEV=1 npm start
endif