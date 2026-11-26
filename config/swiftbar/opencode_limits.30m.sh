#!/usr/bin/env bash

# <swiftbar.hideAbout>true</swiftbar.hideAbout>
# <swiftbar.hideRunInTerminal>true</swiftbar.hideRunInTerminal>
# <swiftbar.hideLastUpdated>true</swiftbar.hideLastUpdated>
# <swiftbar.hideDisablePlugin>true</swiftbar.hideDisablePlugin>

set -euo pipefail

DISPLAY_SCALE=1
RENDER_SCALE=8

CIRCLE_RADIUS=12
RING_THICKNESS=3
FONT_SIZE=9

CIRCLE_SPACING=30
CANVAS_HEIGHT=30
SIDE_MARGIN=16

RED="#F85148"
ORANGE="#FFA657"
TRACK="#555555"
NORMAL="#D0D0D0"

err() {
	echo ":exclamationmark.triangle.fill: | sfcolor=$RED"
	echo "---"
	echo "$1"
	exit 0
}

# MARK: Fetch data

if ! RESPONSE="$(opencode api get /api/experimental/usage/limits 2>/dev/null)"; then
	err "Limits API unavailable"
fi

if ! jq -e '.data.go.rolling.percent | numbers' >/dev/null 2>&1 <<<"$RESPONSE"; then
	err "Limits data unavailable"
fi

read_meter() {
	local period="$1"

	jq -r --arg period "$period" '
		.data.go[$period] |
		[
			(.percent | round | tostring),
			(.resetsAt / 1000 | floor | tostring),
			(.limited | tostring)
		] | @tsv
	' <<<"$RESPONSE"
}

IFS=$'\t' read -r ROLLING_PERCENT ROLLING_RESET ROLLING_LIMITED <<<"$(read_meter "rolling")"
IFS=$'\t' read -r WEEKLY_PERCENT WEEKLY_RESET WEEKLY_LIMITED <<<"$(read_meter "weekly")"
IFS=$'\t' read -r MONTHLY_PERCENT MONTHLY_RESET MONTHLY_LIMITED <<<"$(read_meter "monthly")"

# MARK: Formatting

meter_color() {
	local percent="$1"
	local limited="$2"

	if [[ "$limited" == "true" ]]; then
		echo "$RED"
	elif ((percent >= 90)); then
		echo "$ORANGE"
	else
		echo "$NORMAL"
	fi
}

reset_in() {
	local timestamp="$1"
	local now
	local remaining

	now="$(date +%s)"
	remaining=$((timestamp - now))

	if ((remaining <= 0)); then
		echo "now"
		return
	fi

	local days=$((remaining / 86400))
	local hours=$(((remaining % 86400) / 3600))
	local minutes=$(((remaining % 3600) / 60))

	if ((days > 0)); then
		echo "${days}d ${hours}h"
	elif ((hours > 0)); then
		echo "${hours}h ${minutes}m"
	else
		echo "${minutes}m"
	fi
}

ROLLING_COLOR="$(meter_color "$ROLLING_PERCENT" "$ROLLING_LIMITED")"
WEEKLY_COLOR="$(meter_color "$WEEKLY_PERCENT" "$WEEKLY_LIMITED")"
MONTHLY_COLOR="$(meter_color "$MONTHLY_PERCENT" "$MONTHLY_LIMITED")"

MAX_PERCENT="$ROLLING_PERCENT"

if ((WEEKLY_PERCENT > MAX_PERCENT)); then
	MAX_PERCENT="$WEEKLY_PERCENT"
fi

if ((MONTHLY_PERCENT > MAX_PERCENT)); then
	MAX_PERCENT="$MONTHLY_PERCENT"
fi

if [[ "$ROLLING_LIMITED" == "true" ||
	"$WEEKLY_LIMITED" == "true" ||
	"$MONTHLY_LIMITED" == "true" ]]; then
	STATUS_COLOR="$RED"
elif ((MAX_PERCENT >= 90)); then
	STATUS_COLOR="$ORANGE"
else
	STATUS_COLOR="$NORMAL"
fi

# MARK: Render

DISPLAY_WIDTH="$(awk \
	-v margin="$SIDE_MARGIN" \
	-v spacing="$CIRCLE_SPACING" \
	-v scale="$DISPLAY_SCALE" \
	'BEGIN { printf "%d", (margin * 2 + spacing * 2) * scale + 0.5 }')"

DISPLAY_HEIGHT="$(awk \
	-v height="$CANVAS_HEIGHT" \
	-v scale="$DISPLAY_SCALE" \
	'BEGIN { printf "%d", height * scale + 0.5 }')"

SWIFT_SCRIPT="$HOME/dotfiles/config/swiftbar/opencode-limits.swift"

if ! INDICATORS="$(swift "$SWIFT_SCRIPT" \
	"$ROLLING_PERCENT" "$ROLLING_COLOR" \
	"$WEEKLY_PERCENT" "$WEEKLY_COLOR" \
	"$MONTHLY_PERCENT" "$MONTHLY_COLOR" \
	"$TRACK" \
	"$DISPLAY_SCALE" \
	"$RENDER_SCALE" \
	"$CIRCLE_RADIUS" \
	"$RING_THICKNESS" \
	"$FONT_SIZE" \
	"$CIRCLE_SPACING" \
	"$CANVAS_HEIGHT" \
	"$SIDE_MARGIN" 2>&1)"; then
	err "$INDICATORS"
fi

# MARK: Output

echo " | image=$INDICATORS width=$DISPLAY_WIDTH height=$DISPLAY_HEIGHT color=$STATUS_COLOR"

echo "---"

echo "5h Rolling: ${ROLLING_PERCENT}% used, resets in $(reset_in "$ROLLING_RESET") | color=$ROLLING_COLOR"
echo "Weekly: ${WEEKLY_PERCENT}% used, resets in $(reset_in "$WEEKLY_RESET") | color=$WEEKLY_COLOR"
echo "Monthly: ${MONTHLY_PERCENT}% used, resets in $(reset_in "$MONTHLY_RESET") | color=$MONTHLY_COLOR"

echo "---"

WORKSPACE_URL="$(jq -r '.data.workspace.usageURL // empty' <<<"$RESPONSE")"

if [[ -n "$WORKSPACE_URL" ]]; then
	echo "Open Usage Dashboard | href=$WORKSPACE_URL"
fi

echo "Refresh | refresh=true"
