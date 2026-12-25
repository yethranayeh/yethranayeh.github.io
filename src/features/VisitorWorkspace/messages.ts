import contentEn from "../../i18n/en/content.json";
import menuEn from "../../i18n/en/menu.json";

export type WorkspaceFailure =
  | { kind: "storageBusy" }
  | { kind: "editorTooLarge" }
  | { kind: "notUtf8" }
  | { kind: "binaryFile" }
  | { kind: "readFailed" }
  | { kind: "savedFilesInvalid" }
  | { kind: "savedPathsInvalid" }
  | { kind: "savedFileInvalid" }
  | { kind: "savedTooLarge" }
  | { kind: "savedMissingParent" }
  | { kind: "saveConflict" }
  | { kind: "saveFailed" }
  | { kind: "notWritable" }
  | { kind: "fileNotFound"; path: string }
  | { kind: "isFolder" }
  | { kind: "parentNotFolder" }
  | { kind: "fileTooLarge" }
  | { kind: "workspaceLimit" }
  | { kind: "entryLimit" }
  | { kind: "entryExists" }
  | { kind: "folderNotEmpty" }
  | { kind: "copyIntoSelf" }
  | { kind: "moveIntoSelf" }
  | { kind: "destinationDifferentType" }
  | { kind: "destinationNotEmpty" }
  | { kind: "notAFolder" }
  | { kind: "invalidFilename" }
  | { kind: "uploadExists"; path: string }
  | { kind: "fileChanged" };

export type WorkspaceNotice =
  | { kind: "session" }
  | { kind: "saved" }
  | { kind: "storageBusy" }
  | { kind: "storageUnavailable"; error?: WorkspaceFailure | string };

export type WorkspaceMessage = WorkspaceNotice | WorkspaceFailure;

export type WorkspaceTranslator = (key: string, options?: Record<string, unknown>) => string;

const englishResources: Record<string, unknown> = { content: contentEn, menu: menuEn };

function englishLookup(reference: string): string {
  const colon = reference.indexOf(":");
  const namespace = colon === -1 ? "content" : reference.slice(0, colon);
  const path = colon === -1 ? reference : reference.slice(colon + 1);
  let value: unknown = englishResources[namespace];
  for (const part of path.split(".")) {
    if (value && typeof value === "object" && part in value)
      value = (value as Record<string, unknown>)[part];
    else return reference;
  }
  return typeof value === "string" ? value : reference;
}

function interpolate(template: string, options?: Record<string, unknown>): string {
  const nested = template.replace(/\$t\(([^)]+)\)/g, (_match, reference: string) =>
    englishLookup(reference),
  );
  if (!options) return nested;
  return nested.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, name: string) => {
    const value = options[name];
    return value === undefined || value === null ? match : String(value);
  });
}

const englishT: WorkspaceTranslator = (key, options) => interpolate(englishLookup(key), options);

const failureCodes: Partial<Record<WorkspaceFailure["kind"], string>> = {
  notWritable: "EACCES",
  fileNotFound: "ENOENT",
  isFolder: "EISDIR",
  parentNotFolder: "ENOTDIR",
  notAFolder: "ENOTDIR",
  fileTooLarge: "EPERM",
  workspaceLimit: "EPERM",
  entryLimit: "EPERM",
  copyIntoSelf: "EPERM",
  moveIntoSelf: "EPERM",
  entryExists: "EEXIST",
  destinationDifferentType: "EEXIST",
  folderNotEmpty: "ENOTEMPTY",
  destinationNotEmpty: "ENOTEMPTY",
};

export class WorkspaceError extends Error {
  readonly failure: WorkspaceFailure;
  readonly code?: string;

  constructor(failure: WorkspaceFailure) {
    super(workspaceMessageText(failure, englishT));
    this.name = "WorkspaceError";
    this.failure = failure;
    this.code = failureCodes[failure.kind];
  }
}

export function workspaceMessageText(message: WorkspaceMessage, t: WorkspaceTranslator): string {
  const key = `computer.workspace.${message.kind}`;
  if (message.kind === "storageUnavailable") {
    const error =
      message.error === undefined
        ? ""
        : typeof message.error === "string"
          ? message.error
          : workspaceMessageText(message.error, t);
    return t(key, { error, interpolation: { escapeValue: false } });
  }
  if (message.kind === "fileNotFound" || message.kind === "uploadExists")
    return t(key, { path: message.path, interpolation: { escapeValue: false } });
  return t(key, { interpolation: { escapeValue: false } });
}

export function workspaceErrorMessage(error: unknown, t: WorkspaceTranslator): string {
  if (error instanceof WorkspaceError) return workspaceMessageText(error.failure, t);
  if (error instanceof Error) return error.message;
  return String(error);
}
