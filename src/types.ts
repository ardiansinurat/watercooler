export const TILE = 16;
export const BASE_W = 480;
export const BASE_H = 270;

export interface Vec2 { x: number; y: number; }
export type Dir = 'up' | 'down' | 'left' | 'right';

export interface Zone {
  kind: string;          // 'room' | 'board' | 'desk' | 'coffee' | 'spawn'
  key: string;
  name: string;
  tx: number; ty: number; tw: number; th: number; // satuan petak
}

export interface GameMap {
  width: number; height: number;           // petak
  tileWidth: number; tileHeight: number;   // px (16)
  layers: Record<string, number[]>;        // nama -> array gid (panjang w*h): floor, walls, furniture_below, furniture_above
  collision: boolean[];                    // panjang w*h, true = tidak bisa dilewati (dari layer 'collision')
  zones: Zone[];
  tilesets: Tileset[];
}

export interface RenderItem {
  footY: number;                            // posisi kaki (px dunia) untuk y-sort
  draw(ctx: CanvasRenderingContext2D, camX: number, camY: number): void;
}

export interface Tileset {
  firstgid: number;
  name: string;
  image: string;      // path server, mis. '/assets/Room_Builder_free_16x16.png'
  columns: number;
  tilecount: number;
}
