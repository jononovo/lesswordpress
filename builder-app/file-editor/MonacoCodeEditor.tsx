import { Editor, loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor/editor/editor.api";
import "monaco-editor/features/register.all";
import "monaco-editor/languages/definitions/css/register";
import "monaco-editor/languages/definitions/html/register";
import "monaco-editor/languages/definitions/javascript/register";
import "monaco-editor/languages/definitions/markdown/register";
import "monaco-editor/languages/definitions/xml/register";
import "monaco-editor/languages/features/css/register";
import "monaco-editor/languages/features/html/register";
import "monaco-editor/languages/features/json/register";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
import CssWorker from "monaco-editor/languages/features/css/css.worker?worker";
import HtmlWorker from "monaco-editor/languages/features/html/html.worker?worker";
import JsonWorker from "monaco-editor/languages/features/json/json.worker?worker";
import { publishedSiteFileExtension } from "../../site-publisher/published-site-file-content-types";
import { CodeEditorLoading } from "./CodeEditor";

/*
 * Monaco from this app's own bundle, never from a CDN. Site files need the
 * HTML, CSS and JSON language workers; JavaScript, Markdown and SVG get
 * colouring only, which needs no worker.
 */
self.MonacoEnvironment = {
  getWorker(_workerId, languageLabel) {
    if (languageLabel === "json") return new JsonWorker();
    if (languageLabel === "css" || languageLabel === "scss" || languageLabel === "less") return new CssWorker();
    if (languageLabel === "html" || languageLabel === "handlebars" || languageLabel === "razor") return new HtmlWorker();
    return new EditorWorker();
  },
};
loader.config({ monaco });

const CODE_LANGUAGES_BY_FILE_EXTENSION: Record<string, string> = {
  html: "html",
  htm: "html",
  css: "css",
  js: "javascript",
  json: "json",
  md: "markdown",
  svg: "xml",
  txt: "plaintext",
};

export interface CodeEditorProps {
  filePath: string;
  value: string;
  /** For a file the member can't save, such as a shared Master File. */
  readOnly: boolean;
  onChange: (value: string) => void;
}

/** Hosted's Monaco editor and its settings, for the file at `filePath`. */
export function MonacoCodeEditor({ filePath, value, readOnly, onChange }: CodeEditorProps) {
  return (
    <Editor
      language={CODE_LANGUAGES_BY_FILE_EXTENSION[publishedSiteFileExtension(filePath)] ?? "plaintext"}
      value={value}
      onChange={(changedValue) => onChange(changedValue ?? "")}
      height="100%"
      loading={<CodeEditorLoading />}
      options={{
        minimap: { enabled: false },
        fontSize: 13,
        wordWrap: "on",
        scrollBeyondLastLine: false,
        automaticLayout: true,
        tabSize: 2,
        readOnly,
      }}
    />
  );
}
