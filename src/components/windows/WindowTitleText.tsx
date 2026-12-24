export const WindowTitleText = ({ children }: { children: string }) => (
  <span className="window-title" title={children}>
    {children}
  </span>
);
