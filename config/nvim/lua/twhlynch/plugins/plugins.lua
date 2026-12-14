return {
	"twhlynch/nvim-plugins",
	dev = true,
	dependencies = {
		"nvim-mini/mini.hipatterns", -- for hipatterns
		"petertriho/nvim-scrollbar", -- for regions, scrollbar_marks, and scrollbar_todo
		"neovim/nvim-lspconfig", -- for copy_lspconfig
		"stevearc/conform.nvim", -- for reminder
		"folke/todo-comments.nvim", -- for scrollbar_todo
	},
	lazy = false,
	opts = {
		blame = {
			enabled = false,
			key = "<leader>bf",
		},
		oil_blame = {
			enabled = true,
		},
		copy_lspconfig = {
			enabled = true,
			key = "<leader>LSP",
		},
		fff = {
			enabled = false,
			key = "<leader><leader>",
		},
		origami = {
			enabled = true,
		},
		pear = {
			enabled = true,
			key = "<leader>jp",
			pairs = {
				{
					source_dirs = { "src", "source", "sources" },
					header_dirs = { "include", "includes" },
					source_exts = { ".cpp", ".c", ".cc", ".cxx" },
					header_exts = { ".hpp", ".h", ".hxx" },
				},
				{
					source_exts = { ".frag", ".fs" },
					header_exts = { ".vert", ".vs" },
				},
				{
					source_exts = { ".html" },
					header_exts = { ".js", ".css" },
				},
				{
					source_dirs = { "main" },
					header_dirs = { "test" },
					source_exts = { ".java" },
					header_exts = { "Tests.java", "Test.java" },
				},
			},
		},
		regions = {
			enabled = true,
			region_markers = {
				"MARK: ",
				"#region ",
			},
			divider = {
				enabled = true,
				hl_group = "RegionDivider",
				char = "─",
			},
			keys = {
				next = "]r",
				prev = "[r",
			},
		},
		reminder = {
			ignore_key = "<leader>ii",
			toggle_key = "<leader>iI",
			enabled = true,
			notify = print,
			numbers = true,
		},
		surround = {
			enabled = true,
			prefix = "s",
		},
		hipatterns = {
			enabled = true,
			hex = true,
			rgb = true,
			ansi = true,
			env = true,
			css = true,
			redact = true,
		},
		scrollbar_todo = {
			enabled = true,
		},
		nolint = {
			enabled = true,
			key = "gcs",
		},
		inlay = {
			enabled = true,
			key = "<leader>ih",
		},
		templates = { enabled = true },
		toggle = { enabled = true },
		typst_preview = { enabled = true },
		badchars = {
			enabled = true,
			add = {
				[[\u2013-\u2014]], -- – — en and em dash
				-- [[\u2192]], -- → right arrow
				-- [[\u2026]], -- … elipses
				[[\u201C-\u201D]], -- “ ” double smart quotes
				[[\u2018-\u2019]], -- ‘ ’ single smart quotes
			},
		},
		simple_todo = {
			enabled = true,
			keymap = "<leader><Tab>",
			filepath = "~/TODO.md",
		},
		update_actions = {
			enabled = true,
			ttl_days = 7,
			severity = vim.diagnostic.severity.HINT,
		},
		nerdfont_cheatsheet = { enabled = true },
		paste_history = {
			enabled = true,
			key = "<leader><A-p>",
			max = 100,
		},
		pi = {
			enabled = true,
			key = "<leader>pi",
			win = {
				position = "float",
				relative = "editor",
				border = "rounded",
				width = 0.5,
				height = function()
					return vim.o.lines - vim.o.cmdheight - 3
				end,
				row = 0,
				col = -1,
				backdrop = false,
				zindex = 50,
			},
		},
	},
}
