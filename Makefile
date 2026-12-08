.PHONY: run debug

run:
	npm start

ifeq ($(OS),Windows_NT)
debug:
	set "PANEL_DEV=1" && npm run dev
else
debug:
	PANEL_DEV=1 npm start
endif