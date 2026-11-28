# Wordcraft design

Wordcraft is for learning programming and writing short scripts. Spell out
operations and numbers, write one statement per line, and close blocks with
`end`. A beginner can read their program aloud and run it offline. The runtime
has no filesystem or network commands and bounds repeated work.

```text
remember count as three

define double with amount
    return the amount times two
end

remember result as zero
repeat the count times
    set result to call double with the count
    if the result is greater than four then
        say the result
    otherwise
        say words Small number
    end
    set count to the count minus one
end
```

In a repeat block, use `set` to update an existing variable. Declarations live
in their current function or top-level scope, including declarations made
within a loop. The example declares `result` before the loop and updates it with `set`.

## Execution

Use the existing JavaScript interpreter across VS Code, Node.js, and the
browser. The lexer records words and their source locations. The parser builds
a tree of statements and expressions. The evaluator uses a global environment
and a fresh local environment for each function call. Direct interpretation
keeps diagnostics tied to the Wordcraft source and avoids evaluating generated
JavaScript in the browser.
