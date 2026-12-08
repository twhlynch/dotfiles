---@type vim.lsp.Config
return {
	handlers = {
		["textDocument/publishDiagnostics"] = function(err, result, ctx, _)
			if result and result.diagnostics then
				result.diagnostics = vim.tbl_filter(function(diagnostic)
					return diagnostic.message ~= "Link to non-existent document '_TOC_'"
				end, result.diagnostics)
			end
			vim.lsp.diagnostic.on_publish_diagnostics(err, result, ctx)
		end,
	},
}
