declare module "virtual:source-files" {
  export type SrcFile = {
    kind: "file";
    name: string;
    path: string;
    ext: string;
    hasText: boolean;
    size: number;
  };

  export type SrcFolder = {
    kind: "folder";
    name: string;
    path: string;
    children: Array<SrcFile | SrcFolder>;
  };

  export type SrcEntry = SrcFile | SrcFolder;

  export const srcTree: SrcFolder;
  /** A JSON file with the text of every source file that has one, keyed by `SrcFile.path`. */
  export const sourceTextUrl: string;
}
