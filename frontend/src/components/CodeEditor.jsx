import Editor from "react-simple-code-editor";
import Prism from "prismjs";

import "prismjs/components/prism-c";
import "prismjs/components/prism-clike";
import "prismjs/components/prism-python";

function highlight(code, language) {
  const grammar = language === "c" ? Prism.languages.c : Prism.languages.python;
  return Prism.highlight(code, grammar, language === "c" ? "c" : "python");
}

export default function CodeEditor({ value, onChange, language }) {
  return (
    <div className="editor-shell">
      <div className="editor-toolbar">
        <span className="editor-badge">{language === "c" ? "C" : "Python"}</span>
      </div>
      <Editor
        value={value}
        onValueChange={onChange}
        highlight={(code) => highlight(code, language)}
        padding={16}
        textareaId="submission-code-editor"
        textareaClassName="editor-textarea"
        preClassName="editor-pre"
        className="editor"
        spellCheck={false}
      />
    </div>
  );
}
