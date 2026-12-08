return {
	{
		"vague2k/vague.nvim",
		config = function()
			local c = {
				bg = "#141415",
				inactiveBg = "#1c1c24",
				fg = "#cdcdcd",
				floatBorder = "#878787",
				line = "#252530",
				comment = "#606079",
				builtin = "#b4d4cf",
				func = "#c48282",
				string = "#e8b589",
				number = "#e0a363",
				property = "#c3c3d5",
				constant = "#aeaed1",
				parameter = "#bb9dbd",
				visual = "#333738",
				error = "#d8647e",
				warning = "#f3be7c",
				hint = "#7e98e8",
				operator = "#90a0b5",
				keyword = "#6e94b2",
				type = "#9bb4bc",
				search = "#405065",
				plus = "#7fa563",
				delta = "#f3be7c",

				func_darker = "#bb7070",
				keyword_darker = "#507796",
				conflict = "#faa387",
				red = "#ff0000",
			}

			for _, group in pairs(vim.fn.getcompletion("@lsp", "highlight")) do
				vim.api.nvim_set_hl(0, group, {})
			end

			require("vague").setup({
				transparent = true,
				bold = true,
				italic = true,
				colors = c,
				on_highlights = function(highlights, _)
					-- no visual fg override
					highlights.Visual.fg = nil
					-- no treesitter context bg
					highlights.TreesitterContext = nil
					-- highlights.TreesitterContextLineNumber.bg = nil
					-- no background on Pmenu
					highlights.Pmenu.bg = nil
					-- fix float border
					highlights.FloatBorder = { fg = c.floatBorder }
					-- blink cmp
					highlights.BlinkCmpMenuSelection = { fg = c.constant, bg = c.line } -- selected item
					highlights.BlinkCmpLabel = { fg = c.fg } -- item label
					highlights.BlinkCmpLabelMatch = { fg = c.delta } -- matching text
					highlights.BlinkCmpMenuBorder = { link = "FloatBorder" } -- border
					highlights.BlinkCmpKind = { fg = c.constant } -- item icon
					-- errors
					highlights.Error = { fg = c.error }
					highlights.NvimInternalError = { fg = c.warning, bg = c.red }

					-- oil git
					highlights.OilGitModifiedStaged = { fg = c.delta }
					highlights.OilGitModifiedUnstaged = { fg = c.number }
					highlights.OilGitRenamed = { fg = c.hint }
					highlights.OilGitDeleted = { fg = c.error }
					highlights.OilGitCopied = { fg = c.hint }
					highlights.OilGitConflict = { fg = c.conflict }
					highlights.OilGitUntracked = { fg = c.plus }
					highlights.OilGitAdded = { fg = c.plus }
					highlights.OilGitIgnored = { fg = c.comment }

					-- oil
					highlights.OilExecutable = { link = "OilFile" }

					-- dap
					highlights.DapBreakpoint = { fg = c.error }
					highlights.DapBreakpointCondition = { fg = c.delta }
					highlights.DapBreakpointRejected = { fg = c.floatBorder }
					highlights.DapStopped = { fg = c.plus }
					highlights.DapStoppedLine = { bg = c.inactiveBg }

					-- icons
					highlights.MiniIconsAzure = { fg = c.keyword }
					highlights.MiniIconsBlue = { fg = c.hint }
					highlights.MiniIconsCyan = { fg = c.property }
					highlights.MiniIconsGreen = { fg = c.plus }
					highlights.MiniIconsGrey = { fg = c.floatBorder }
					highlights.MiniIconsOrange = { fg = c.conflict }
					highlights.MiniIconsPurple = { fg = c.parameter }
					highlights.MiniIconsRed = { fg = c.func }
					highlights.MiniIconsYellow = { fg = c.delta }

					-- pairs
					highlights.BlinkPairsOrange = { fg = c.operator }
					highlights.BlinkPairsPurple = { fg = c.keyword }
					highlights.BlinkPairsBlue = { fg = c.keyword_darker }
					highlights.BlinkPairsUnmatched = { fg = c.error }

					-- diff
					highlights.GitSignsDeleteInline = { bg = "#7E1F34" }
					highlights.GitSignsAddInline = { bg = "#3F5330" }
					highlights.GitSignsChangeInline = { bg = "#3F5330" }

					-- delimiters as operators
					highlights["Delimiter"] = { link = "Operator" }
					highlights["@lsp.type.operator.cpp"] = {} -- let treesitter handle new/delete
					-- variable
					highlights["@variable"] = { link = "Constant" }
					-- darken readonly methods
					highlights["@lsp.typemod.method.readonly.cpp"] = { fg = c.func_darker }
					-- color functions
					-- highlights["@lsp.typemod.function"].fg = c.func
					highlights["@lsp.type.function"].fg = c.func
					highlights["@function.call"].fg = c.func
					highlights["@function.method.call"].fg = c.func
					-- color macros like functions
					highlights["@lsp.type.macro"].fg = c.func
					highlights.Macro = { fg = c.func }
					highlights.PreProc = { fg = c.func }
					-- python docs are comments
					highlights["@string.documentation.python"] = { fg = c.comment }
					-- lua docs are darker
					highlights["@keyword.return.luadoc"] = { fg = c.keyword_darker }
					highlights["@keyword.luadoc"] = { fg = c.keyword_darker }
					highlights["@lsp.typemod.keyword.documentation.lua"] = { fg = c.keyword_darker }
					highlights["@lsp.type.type"] = { fg = c.type }
					highlights["@lsp.type.keyword"] = { fg = c.keyword }
					-- lua macros are types
					highlights["@lsp.type.macro.lua"] = { fg = c.type }
					highlights["@function.macro.luadoc"] = { fg = c.type }
					-- adjust diagnostics
					highlights.DiagnosticUnderlineWarn.bold = nil
					-- not a comment! this is disabled code from preprocessors
					highlights["@lsp.type.comment.cpp"] = { link = "DiagnosticUnnecessary" }
					highlights["@lsp.type.comment.c"] = { link = "DiagnosticUnnecessary" }
					highlights["DiagnosticUnnecessary"] = { dim = true }
					-- java
					highlights["@lsp.type.modifier.java"] = { link = "Keyword" }
					-- cmake darken builtins
					highlights["@function.builtin.cmake"] = { fg = c.func_darker }

					highlights.Whitespace.fg = c.line

					highlights.ScrollbarThumb = { bg = c.inactiveBg }
					highlights.ScrollbarThumbPressed = { bg = c.visual }
					highlights.ScrollbarMark = { fg = c.constant }
					highlights.ScrollbarSearch = { fg = c.delta }

					highlights.IncSearch = { fg = c.delta, bold = true }

					highlights["@label.special.lc3"] = { link = "@function.lc3" }

					highlights["@callout.note"] = { fg = c.fg }
					highlights["@callout.note.title"] = { fg = c.hint, bold = true }
					highlights["@callout.note.marker"] = { fg = c.hint, bold = true }
					highlights["@callout.tip"] = { fg = c.fg }
					highlights["@callout.tip.title"] = { fg = c.plus, bold = true }
					highlights["@callout.tip.marker"] = { fg = c.plus, bold = true }
					highlights["@callout.important"] = { fg = c.fg }
					highlights["@callout.important.title"] = { fg = c.parameter, bold = true }
					highlights["@callout.important.marker"] = { fg = c.parameter, bold = true }
					highlights["@callout.warning"] = { fg = c.fg }
					highlights["@callout.warning.title"] = { fg = c.warning, bold = true }
					highlights["@callout.warning.marker"] = { fg = c.warning, bold = true }
					highlights["@callout.caution"] = { fg = c.fg }
					highlights["@callout.caution.title"] = { fg = c.error, bold = true }
					highlights["@callout.caution.marker"] = { fg = c.error, bold = true }
				end,
			})
			vim.cmd("colorscheme vague")
			vim.cmd(":hi BlinkCmpMenu guibg=NONE")
			vim.cmd(":hi statusline guibg=NONE")
		end,
	},
}
