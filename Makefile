REMOTE_OS_IP ?= 127.0.0.1
REMOTE_OS_PORT ?= 8787
REMOTE_OS_URL ?= http://$(REMOTE_OS_IP):$(REMOTE_OS_PORT)

.PHONY: run run-os-host run-remote

run:
	PANEL_CONTROL_REMOTE_OS_URL= npm start

run-os-host:
	cargo run --manifest-path os-hosts/Cargo.toml

run-remote:
	PANEL_CONTROL_REMOTE_OS_URL="$(REMOTE_OS_URL)" npm start
