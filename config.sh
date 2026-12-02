#!/usr/bin/env zsh

set -euo pipefail

function label() {
	echo "---> $@"
}

function privileged() {
	local target="$1"
	shift

	if [[ -w "$target" ]]; then
		command "$@"
	else
		sudo "$@"
	fi
}

function mv() {
	privileged "$2" mv "$@"
}

function cp() {
	privileged "$2" cp "$@"
}

function mkdir() {
	privileged "$2" mkdir "$@"
}

function rm() {
	privileged "$2" rm "$@"
}

function ln() {
	privileged "$2" ln "$@"
}

function backup() {
	target="$1"

	if [ -L "$target" ]; then
		rm -f "$target"
	elif [ -e "$target" ]; then
		mv "$target" "$target.backup"
		label "Backed up $target to $target.backup"
	fi
}

function symlink() {
	file="$PWD/$1"
	link="$2"

	if [ ! -e "$file" ]; then
		label "$file not found"
	else
		mkdir -p "$(dirname "$link")"
		backup "$link"
		ln -s "$file" "$link"
		label "Symlinked $link"
	fi
}

function copy() {
	file="$PWD/$1"
	dest="$2"

	if [ ! -e "$file" ]; then
		label "$file not found"
	else
		mkdir -p "$(dirname "$dest")"
		backup "$dest"
		cp "$file" "$dest"
		label "Copied $dest"
	fi
}

# ~ configs
for name in .hushlogin .zshrc .zprofile .tmux.conf .gitconfig .pi/agent/themes .pi/agent/extensions .pi/agent/models.json .pi/agent/settings.json .pi/agent/keybindings.json .pi/agent/mcp.json .pi/agent/sandbox.json; do
	symlink "config/$name" "$HOME/$name"
done

# ~/.config configs

for name in fontconfig vicinae hypr wofi dunst waybar nvim ohmyposh ghostty lazygit bat fastfetch git gh yazi nix opencode/themes opencode/AGENTS.md opencode/opencode.jsonc opencode/cli.json opencode/plugins; do
	symlink "config/$name" "$HOME/.config/$name"
done

# alternate location configs (linux only)

if [[ "$(uname)" == "Linux" ]]; then
	# nix system config
	LINE="include $HOME/.config/nix/nix.conf"
	grep -qxF "$LINE" /etc/nix/nix.conf || printf '\n%s\n' "$LINE" | sudo tee -a /etc/nix/nix.conf > /dev/null

	# helium apparmor permission
	HELIUM_BIN="$(readlink -f "$(find "$(dirname "$(readlink -f "$(command -v helium)")")/.." -path '*/opt/helium/helium' -type f -print -quit)")"
	sudo tee /etc/apparmor.d/helium >/dev/null <<-EOF
	abi <abi/4.0>,
	include <tunables/global>
	profile helium ${HELIUM_BIN} flags=(unconfined) {
		userns,
	}
	EOF
	sudo apparmor_parser -r /etc/apparmor.d/helium

fi

# alternate location configs (macos only)

if [[ "$(uname)" == "Darwin" ]]; then

	# vscode
	for name in settings.json keybindings.json; do
		symlink "config/vscode/$name" "$HOME/Library/Application Support/Code/User/$name"
	done

	# xcode
	for name in FontAndColorThemes/Vague.xccolortheme; do
		symlink "config/macos/xcode/$name" "$HOME/Library/Developer/Xcode/UserData/$name"
	done

	# macos key remaps
	for name in com.local.KeyRemapping.plist; do
		symlink "config/macos/LaunchAgents/$name" "$HOME/Library/LaunchAgents/$name"
	done

	# macos file limit override
	for name in limit.maxfiles.plist; do
		copy "config/macos/LaunchDaemons/$name" "/Library/LaunchDaemons/$name"
	done

	# macos automations
	for name in nvim.workflow nvim.app; do
		symlink "config/macos/Services/$name" "$HOME/Library/Services/$name"
	done

fi

# other

# ensure ~/bin exist (dir for arbitrary bins)
mkdir -p "$HOME/bin"

# apple defaults

if [[ "$(uname)" == "Darwin" ]]; then

	# Dock
	defaults write com.apple.dock autohide-delay -int 0
	defaults write com.apple.dock autohide-time-modifier -float 0.5
	defaults write com.apple.dock tilesize -int 40
	defaults write com.apple.dock show-process-indicators -int 1
	defaults write com.apple.dock show-recents -int 0
	defaults write com.apple.dock orientation -string bottom
	defaults write com.apple.dock mineffect -string scale
	defaults write com.apple.dock magnification -int 0
	defaults write com.apple.dock expose-animation-duration 0
	# WindowManager
	defaults write com.apple.WindowManager AnimationSpeed -float 5.0
	defaults write com.apple.WindowManager EnableTiledWindowMargins -int 0
	# screenshot shadow and margin
	defaults write com.apple.screencapture "disable-shadow" -bool "true"
	# arc browser icon
	defaults write company.thebrowser.Browser currentAppIconName hologram
	# disable double space for '.'
	defaults write NSGlobalDomain NSAutomaticPeriodSubstitutionEnabled -bool false
	# Window appearance
	defaults write -g NSSplitViewItemSidebarDefaultsToFloatingAppearance -bool false
	defaults write -g NSConvolutionOverride1 -float 15

	label "Setup macos defaults"

	# reloading

	# reload macos
	killall Dock
	killall WindowManager
	killall Finder

fi

# reload nix

if [[ "$(uname)" == "Linux" ]]; then
	sudo systemctl restart nix-daemon.service
fi

# reload bat theme
bat cache --build > /dev/null

# reload ghostty

if [[ "$(uname)" == "Darwin" ]]; then
	osascript "$HOME/.config/ghostty/reload_ghostty_config.scpt" &>/dev/null
fi

# reload zsh
set +u
unalias -a; source ~/.zshrc

label "config complete!"
