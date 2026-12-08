-- https://github.com/neovim/nvim-lspconfig/tree/master/lsp
local lsp_list = {
	-- lua
	"lua_ls",
	"selene",
	-- bash
	"bashls",
	-- markdown
	"marksman",
	-- python
	"basedpyright",
	"ruff",
	-- rust
	"rust_analyzer",
	-- c, cpp, etc
	"clangd",
	"cmake",
	"arduino_language_server",
	-- shaders
	"glsl_analyzer",
	-- java
	"jdtls",
	-- latex
	"ltex_plus",
	"texlab",
	-- web
	"eslint",
	"cssls",
	"html",
	"emmet_language_server",
	"vtsls",
	"vue_ls",
	"astro",
	"mdx_analyzer",
	-- configs
	"yamlls",
	"jsonls",
	-- zig
	"zls",
	-- other
	"ast_grep",
}

local formatters = {
	lua = { "stylua" },
	python = { "ruff" },
	jupyter = { "black" },
	rust = { "rustfmt" },
	-- go = { "gofumpt" },
	cpp = { "clang-format" },
	c = { "clang-format" },
	arduino = { "clang-format" },
	cmake = { "gersemi" },
	bash = { "shfmt" },
	zsh = { "beautysh" },
	tex = { "bibtex-tidy" },
	proto = { "buf" },
	java = { "palantir-java-format" },
	yaml = { "prettier" },
	-- web
	typescriptreact = { "prettier" },
	javascript = { "prettier" },
	typescript = { "prettier" },
	json = { "prettier" },
	jsonc = { "prettier" },
	html = { "prettier" },
	css = { "prettier" },
	astro = { "prettier" },
	vue = { "prettier" },
	svg = { "prettier" },
	xml = { "prettier" },
	markdown = { "prettier" },
	nix = { "nixfmt" },
}

-- skip auto install
local no_install = {
	-- deprecated from mason registry
	["rustfmt"] = true,
	-- install with rust
	["rust_analyzer"] = true,
	-- install with nix
	["nixfmt"] = true,
	-- use system install
	["clang-format"] = true,
	["clang-tidy"] = true,
	["clangd"] = true,
	["arduino-language-server"] = true,
	-- might noit want
	["palantir-java-format"] = true,
	["jdtls"] = true,
	["ltex_plus"] = true,
	["zls"] = true,
	["vtsls"] = true,
	["vue_ls"] = true,
	["astro"] = true,
	["mdx_analyzer"] = true,
}

return {
	"mason-org/mason-lspconfig.nvim",
	dependencies = {
		{ "mason-org/mason.nvim", opts = { PATH = "append" } },
		{
			"neovim/nvim-lspconfig",
			init = function()
				local lsp_path = require("lazy.core.config").options.root .. "/nvim-lspconfig"
				vim.opt.runtimepath:prepend(lsp_path)
			end,
		}, -- lsp config data
		"stevearc/conform.nvim", -- formatter
	},

	opts = {
		automatic_enable = true,
		ensure_installed = lsp_list,
	},

	config = function(opts)
		local mason = require("mason")
		local registry = require("mason-registry")
		local lspconfig = require("mason-lspconfig")
		local conform = require("conform")

		-- mason.setup()
		-- lspconfig.setup(opts)

		local installed = {}
		local mason_tools = {}
		local mapping = lspconfig.get_mappings()

		-- add lsps to tools list
		for _, name in ipairs(lsp_list) do
			local mapped = mapping.lspconfig_to_package[name] or nil
			if mapped then
				table.insert(mason_tools, mapped)
			end
		end

		-- add formatters to tools list
		for _, value in pairs(formatters) do
			local name = value[1]
			if name and not no_install[name] then
				table.insert(mason_tools, name)
			end
		end

		for _, name in ipairs(mason_tools) do
			local mapped = mapping.lspconfig_to_package[name] or name
			local package = registry.get_package(mapped)
			if package then
				if not installed[package] then
					installed[package] = true
					if not package:is_installed() then
						vim.notify("Installing Mason package: " .. package.name, vim.log.levels.INFO)
						package:once("install:success", function()
							vim.notify("Installed Mason package: " .. package.name, vim.log.levels.INFO)
						end)
						package:once("install:failed", function()
							vim.notify("Failed to install Mason package: " .. name, vim.log.levels.ERROR)
						end)
						package:install()
					end
				end
			else
				vim.notify("Invalid Mason package: " .. name, vim.log.levels.ERROR)
			end
		end

		vim.lsp.enable(lsp_list)
		vim.lsp.enable({ "swipl", "asp_lsp", "tinymist", "sourcekit" })

		-- formatting
		conform.setup({
			formatters_by_ft = formatters,
			default_format_opts = {
				lsp_format = "fallback",
			},
			formatters = {
				beautysh = {
					append_args = { "--tab" },
				},
				prettier = {
					prepend_args = function(_, ctx)
						if ctx.filename:match("%.svg$") or ctx.filename:match("%.xml$") then
							return { "--parser", "html" }
						end
						return {}
					end,
				},
				black = {
					command = "black",
					args = { "--quiet", "-" },
					stdin = true,
				},
			},
		})

		vim.keymap.set({ "n", "v" }, "<leader>lf", function()
			conform.format(nil, function(_, did_edit)
				print((did_edit and "" or "Already ") .. "Formatted")
			end)
		end, { noremap = true, silent = true, desc = "Format current buffer" })

		vim.api.nvim_create_user_command("Format", function()
			conform.format({ async = false })
		end, { bar = true })

		local doxygen_ns = vim.api.nvim_create_namespace("doxygen_conceal")
		local function conceal_doxygen(bufnr)
			vim.api.nvim_buf_clear_namespace(bufnr, doxygen_ns, 0, -1)

			for lnum, line in ipairs(vim.api.nvim_buf_get_lines(bufnr, 0, -1, false)) do
				local start_col, end_col, word = line:find("@%*?(%w+)%*?")

				while start_col do
					vim.api.nvim_buf_set_extmark(bufnr, doxygen_ns, lnum - 1, start_col - 1, {
						end_col = end_col,
						conceal = "",
						virt_text = {
							{
								word:sub(1, 1):upper() .. word:sub(2),
								"Keyword",
							},
						},
						virt_text_pos = "inline",
						hl_mode = "replace",
					})

					start_col, end_col, word = line:find("@%*?(%w+)%*?", end_col + 1)
				end
			end
		end

		local autocmd = vim.api.nvim_create_autocmd
		autocmd("LspAttach", {
			callback = function(e)
				-- stylua: ignore start
				vim.keymap.set("n", "K", function() vim.lsp.buf.hover({ border = "rounded", }) end, { buf = e.buf, desc = "Hover" })
				vim.keymap.set("n", "<leader>la", vim.lsp.buf.code_action, { buf = e.buf, desc = "Code action" })
				vim.keymap.set("n", "<leader>lr", vim.lsp.buf.rename, { buf = e.buf, desc = "Rename symbol" })
				vim.keymap.set("n", "<leader>lk", vim.diagnostic.open_float, { buf = e.buf, desc = "Open float" })
				-- stylua: ignore end

				-- override hover float to keep markdown syntax hidded when entering the window
				local orig_open = vim.lsp.util.open_floating_preview
				---@diagnostic disable-next-line: redefined-local, duplicate-set-field
				vim.lsp.util.open_floating_preview = function(contents, syntax, opts)
					local bufnr, winid = orig_open(contents, syntax, opts)
					if syntax == "markdown" and vim.api.nvim_win_is_valid(winid) then
						vim.wo[winid].concealcursor = "nv"
						vim.wo[winid].conceallevel = 2
						vim.wo[winid].scrolloff = 0
						conceal_doxygen(bufnr)
						if vim.w[winid].badchars_matchid then
							-- idk why this errors, whole things weird
							pcall(vim.fn.matchdelete, vim.w[winid].badchars_matchid, winid)
						end
					end
					return bufnr, winid
				end
			end,
		})
	end,
}
