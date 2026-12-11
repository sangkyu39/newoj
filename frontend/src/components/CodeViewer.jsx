import Prism from "prismjs";

import "prismjs/components/prism-c";
import "prismjs/components/prism-clike";
import "prismjs/components/prism-python";

function highlight(code, language) {
  const grammar = language === "c" ? Prism.languages.c : Prism.languages.python;
  return Prism.highlight(code, grammar, language === "c" ? "c" : "python");
}

export default function CodeViewer({ value, language }) {
  return (
    <div className="editor-shell code-viewer dark-code-viewer">
      <div className="editor-toolbar">
        <span className="editor-badge">{language === "c" ? "C" : "Python"}</span>
      </div>
      <pre
        className="editor-pre code-viewer-pre"
        dangerouslySetInnerHTML={{ __html: highlight(value || "", language) }}
      />
    </div>
  );
}
