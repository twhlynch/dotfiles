local startup = require("src.startup")

return function(first)
	hl.exec_cmd("killall hypridle; hypridle")
	hl.exec_cmd("killall hyprpaper; hyprpaper")
	hl.exec_cmd("pkill waybar; waybar")
	hl.exec_cmd("killall dunst; dunst")
	hl.exec_cmd("vicinae server")
	hl.exec_cmd("nm-applet --indicator")
	hl.exec_cmd("ollama serve")

	if first then
		hl.exec_cmd("wl-paste --type text --watch cliphist store")
		hl.exec_cmd("wl-paste --type image --watch cliphist store")

		startup.run()
	end
end
