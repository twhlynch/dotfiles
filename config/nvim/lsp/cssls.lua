---@type vim.lsp.Config
return {
	---@type lspconfig.settings.cssls
	settings = {
		css = {
			lint = {
				unknownAtRules = "ignore",
			},
		},
		less = {
			lint = {
				unknownAtRules = "ignore",
			},
		},
	},
}
