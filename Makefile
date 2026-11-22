# Snagproof make targets.
SHELL := /bin/bash
.DEFAULT_GOAL := help

.PHONY: help setup web build android test scrub deploy

help:
	@echo "targets: setup web build android test scrub deploy"

setup:
	pnpm -C apps/web install

web:
	pnpm -C apps/web dev

build:
	pnpm -C apps/web build

android:
	cd apps/android && ./gradlew :app:assembleJudge

test:
	pnpm -C apps/web test
	uv run pytest eval/tests
	cd apps/android && ./gradlew :app:testDebugUnitTest

scrub:
	bash scripts/scrub_check.sh

deploy:
	pnpm -C apps/web build && firebase deploy --only hosting,firestore,storage,remoteconfig
