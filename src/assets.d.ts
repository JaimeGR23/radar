// Files Bun reads as text or bytes when it builds Radar.
declare module "*.css" {
  const text: string;
  export default text;
}
declare module "*.html" {
  const text: string;
  export default text;
}
declare module "*.md" {
  const text: string;
  export default text;
}
declare module "*.ico" {
  const file: string;
  export default file;
}
