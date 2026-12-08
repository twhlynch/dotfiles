; extends

; > [!important] callout title
; >
; > callout body

; continuation prefixes '>' inside callouts

((block_quote
  (block_quote_marker)
  . (paragraph (inline) @_callout_header)
  [
    (block_continuation) @callout.note.marker
    (_ (block_continuation) @callout.note.marker)
    (_ (_ (block_continuation) @callout.note.marker))
    (_ (_ (_ (block_continuation) @callout.note.marker)))
    (_ (_ (_ (_ (block_continuation) @callout.note.marker))))
    (_ (_ (_ (_ (_ (block_continuation) @callout.note.marker)))))
    (_ (_ (_ (_ (_ (_ (block_continuation) @callout.note.marker))))))
  ])
  (#match? @_callout_header "\\m\\c^\\s*\\[\\s*!\\s*\\%(note\\|info\\)\\s*\\]")
  (#set! @callout.note.marker priority 120))

((block_quote
  (block_quote_marker)
  . (paragraph (inline) @_callout_header)
  [
    (block_continuation) @callout.tip.marker
    (_ (block_continuation) @callout.tip.marker)
    (_ (_ (block_continuation) @callout.tip.marker))
    (_ (_ (_ (block_continuation) @callout.tip.marker)))
    (_ (_ (_ (_ (block_continuation) @callout.tip.marker))))
    (_ (_ (_ (_ (_ (block_continuation) @callout.tip.marker)))))
    (_ (_ (_ (_ (_ (_ (block_continuation) @callout.tip.marker))))))
  ])
  (#match? @_callout_header "\\m\\c^\\s*\\[\\s*!\\s*\\%(tip\\|hint\\|success\\)\\s*\\]")
  (#set! @callout.tip.marker priority 120))

((block_quote
  (block_quote_marker)
  . (paragraph (inline) @_callout_header)
  [
    (block_continuation) @callout.important.marker
    (_ (block_continuation) @callout.important.marker)
    (_ (_ (block_continuation) @callout.important.marker))
    (_ (_ (_ (block_continuation) @callout.important.marker)))
    (_ (_ (_ (_ (block_continuation) @callout.important.marker))))
    (_ (_ (_ (_ (_ (block_continuation) @callout.important.marker)))))
    (_ (_ (_ (_ (_ (_ (block_continuation) @callout.important.marker))))))
  ])
  (#match? @_callout_header "\\m\\c^\\s*\\[\\s*!\\s*\\%(important\\)\\s*\\]")
  (#set! @callout.important.marker priority 120))

((block_quote
  (block_quote_marker)
  . (paragraph (inline) @_callout_header)
  [
    (block_continuation) @callout.warning.marker
    (_ (block_continuation) @callout.warning.marker)
    (_ (_ (block_continuation) @callout.warning.marker))
    (_ (_ (_ (block_continuation) @callout.warning.marker)))
    (_ (_ (_ (_ (block_continuation) @callout.warning.marker))))
    (_ (_ (_ (_ (_ (block_continuation) @callout.warning.marker)))))
    (_ (_ (_ (_ (_ (_ (block_continuation) @callout.warning.marker))))))
  ])
  (#match? @_callout_header "\\m\\c^\\s*\\[\\s*!\\s*\\%(warning\\|warn\\)\\s*\\]")
  (#set! @callout.warning.marker priority 120))

((block_quote
  (block_quote_marker)
  . (paragraph (inline) @_callout_header)
  [
    (block_continuation) @callout.caution.marker
    (_ (block_continuation) @callout.caution.marker)
    (_ (_ (block_continuation) @callout.caution.marker))
    (_ (_ (_ (block_continuation) @callout.caution.marker)))
    (_ (_ (_ (_ (block_continuation) @callout.caution.marker))))
    (_ (_ (_ (_ (_ (block_continuation) @callout.caution.marker)))))
    (_ (_ (_ (_ (_ (_ (block_continuation) @callout.caution.marker))))))
  ])
  (#match? @_callout_header "\\m\\c^\\s*\\[\\s*!\\s*\\%(caution\\|danger\\|error\\)\\s*\\]")
  (#set! @callout.caution.marker priority 120))

; callouts

((block_quote
  (block_quote_marker) @callout.note.marker
  . (paragraph
      (inline
        (block_continuation)* @callout.note.marker) @callout.note.title
      (block_continuation)* @callout.note.marker)) @callout.note
  (#match? @callout.note.title "\\m\\c^\\s*\\[\\s*!\\s*\\%(note\\|info\\)\\s*\\]")
  (#set! @callout.note priority 90)
  (#set! @callout.note.title priority 110)
  (#set! @callout.note.marker priority 120))

((block_quote
  (block_quote_marker) @callout.tip.marker
  . (paragraph
      (inline
        (block_continuation)* @callout.tip.marker) @callout.tip.title
      (block_continuation)* @callout.tip.marker)) @callout.tip
  (#match? @callout.tip.title "\\m\\c^\\s*\\[\\s*!\\s*\\%(tip\\|hint\\|success\\)\\s*\\]")
  (#set! @callout.tip priority 90)
  (#set! @callout.tip.title priority 110)
  (#set! @callout.tip.marker priority 120))

((block_quote
  (block_quote_marker) @callout.important.marker
  . (paragraph
      (inline
        (block_continuation)* @callout.important.marker) @callout.important.title
      (block_continuation)* @callout.important.marker)) @callout.important
  (#match? @callout.important.title "\\m\\c^\\s*\\[\\s*!\\s*important\\s*\\]")
  (#set! @callout.important priority 90)
  (#set! @callout.important.title priority 110)
  (#set! @callout.important.marker priority 120))

((block_quote
  (block_quote_marker) @callout.warning.marker
  . (paragraph
      (inline
        (block_continuation)* @callout.warning.marker) @callout.warning.title
      (block_continuation)* @callout.warning.marker)) @callout.warning
  (#match? @callout.warning.title "\\m\\c^\\s*\\[\\s*!\\s*\\%(warning\\|warn\\)\\s*\\]")
  (#set! @callout.warning priority 90)
  (#set! @callout.warning.title priority 110)
  (#set! @callout.warning.marker priority 120))

((block_quote
  (block_quote_marker) @callout.caution.marker
  . (paragraph
      (inline
        (block_continuation)* @callout.caution.marker) @callout.caution.title
      (block_continuation)* @callout.caution.marker)) @callout.caution
  (#match? @callout.caution.title "\\m\\c^\\s*\\[\\s*!\\s*\\%(caution\\|danger\\|error\\)\\s*\\]")
  (#set! @callout.caution priority 90)
  (#set! @callout.caution.title priority 110)
  (#set! @callout.caution.marker priority 120))

