REMOTE_OS_IP ?= 127.0.0.1
REMOTE_OS_PORT ?= 41837
REMOTE_OS_URL ?= http://$(REMOTE_OS_IP):$(REMOTE_OS_PORT)
CARGO ?= $(if $(wildcard $(HOME)/.cargo/bin/cargo),$(HOME)/.cargo/bin/cargo,cargo)

.PHONY: run run-remote run-os-host debug

run:
	@set -eu; \
	$(MAKE) run-os-host & \
	host_pid=$$!; \
	trap 'kill "$$host_pid" 2>/dev/null || true; wait "$$host_pid" 2>/dev/null || true' EXIT; \
	trap 'exit 130' INT; \
	trap 'exit 143' TERM; \
	until curl --silent --fail "$(REMOTE_OS_URL)/v1/cpu" >/dev/null; do \
		if ! kill -0 "$$host_pid" 2>/dev/null; then \
			echo "OS host exited before becoming ready" >&2; \
			wait "$$host_pid"; \
			exit 1; \
		fi; \
		sleep 1; \
	done; \
	$(MAKE) run-remote

run-remote:
	PANEL_CONTROL_REMOTE_OS_URL="$(REMOTE_OS_URL)" npm start

debug:
	@set -eu; \
	$(MAKE) run-os-host & \
	host_pid=$$!; \
	trap 'kill "$$host_pid" 2>/dev/null || true; wait "$$host_pid" 2>/dev/null || true' EXIT; \
	trap 'exit 130' INT; \
	trap 'exit 143' TERM; \
	until curl --silent --fail "$(REMOTE_OS_URL)/v1/cpu" >/dev/null; do \
		if ! kill -0 "$$host_pid" 2>/dev/null; then \
			echo "OS host exited before becoming ready" >&2; \
			wait "$$host_pid"; \
			exit 1; \
		fi; \
		sleep 1; \
	done; \
	PANEL_CONTROL_REMOTE_OS_URL="$(REMOTE_OS_URL)" PANEL_DEV=1 npm start

run-os-host:
	$(CARGO) run --manifest-path os-hosts/Cargo.toml
