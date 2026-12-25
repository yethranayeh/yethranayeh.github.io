declare module "virtual:public-files" {
  export type MediaType = "image" | "video" | "audio" | "other";

  export type PublicFile = {
    kind: "file";
    name: string;
    path: string;
    ext: string;
    mediaType: MediaType;
  };

  export type PublicFolder = {
    kind: "folder";
    name: string;
    path: string;
    children: Array<PublicFile | PublicFolder>;
  };

  export type PublicEntry = PublicFile | PublicFolder;

  export const tree: PublicFolder;
}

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
