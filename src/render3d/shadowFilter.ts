import * as THREE from 'three';

/**
 * Soft shadow edges without a dot pattern. three.js softens an edge with five samples turned by a
 * noise that differs from pixel to pixel, which shows as fine stripes on white surfaces. This
 * takes evenly weighted neighbours instead (a tent 3 texels wide with 4 samples, or 5 wide with 9,
 * each sample already the mean of 4 texels), so an edge is a smooth slope.
 */

/** `sun.shadow.radius` that asks for the wide tent; anything smaller gets the narrow one. */
export const WIDE_TENT = 2;
export const NARROW_TENT = 1;

const TENT = /* glsl */ `
				vec2 at = shadowCoord.xy * shadowMapSize;
				vec2 base = floor( at + 0.5 );
				vec2 f = at + 0.5 - base;
				base -= 0.5;
				if ( shadowRadius > 1.5 ) {
					vec3 wu = vec3( 4.0 - 3.0 * f.x, 7.0, 1.0 + 3.0 * f.x );
					vec3 wv = vec3( 4.0 - 3.0 * f.y, 7.0, 1.0 + 3.0 * f.y );
					vec3 du = vec3( ( 3.0 - 2.0 * f.x ) / wu.x - 2.0, ( 3.0 + f.x ) / 7.0, f.x / wu.z + 2.0 );
					vec3 dv = vec3( ( 3.0 - 2.0 * f.y ) / wv.x - 2.0, ( 3.0 + f.y ) / 7.0, f.y / wv.z + 2.0 );
					shadow = 0.0;
					for ( int i = 0; i < 3; i ++ ) {
						for ( int j = 0; j < 3; j ++ ) {
							shadow += wu[ i ] * wv[ j ] * texture( shadowMap, vec3( ( base + vec2( du[ i ], dv[ j ] ) ) * texelSize, shadowCoord.z ) );
						}
					}
					shadow /= 144.0;
				} else {
					vec2 wu = vec2( 3.0 - 2.0 * f.x, 1.0 + 2.0 * f.x );
					vec2 wv = vec2( 3.0 - 2.0 * f.y, 1.0 + 2.0 * f.y );
					vec2 du = vec2( ( 2.0 - f.x ) / wu.x - 1.0, f.x / wu.y + 1.0 );
					vec2 dv = vec2( ( 2.0 - f.y ) / wv.x - 1.0, f.y / wv.y + 1.0 );
					shadow = (
						wu.x * wv.x * texture( shadowMap, vec3( ( base + vec2( du.x, dv.x ) ) * texelSize, shadowCoord.z ) ) +
						wu.y * wv.x * texture( shadowMap, vec3( ( base + vec2( du.y, dv.x ) ) * texelSize, shadowCoord.z ) ) +
						wu.x * wv.y * texture( shadowMap, vec3( ( base + vec2( du.x, dv.y ) ) * texelSize, shadowCoord.z ) ) +
						wu.y * wv.y * texture( shadowMap, vec3( ( base + vec2( du.y, dv.y ) ) * texelSize, shadowCoord.z ) )
					) / 16.0;
				}
`;

/** Puts the filter in three.js's shadow code; true once it is there. Call it before the first material is compiled. */
export function useSmoothShadows(): boolean {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (chunk.includes(TENT)) return true;
  const from = chunk.indexOf('float radius = shadowRadius * texelSize.x;');
  const end = ') * 0.2;';
  const to = chunk.indexOf(end, from);
  if (from < 0 || to < 0) return false;
  THREE.ShaderChunk.shadowmap_pars_fragment =
    chunk.slice(0, from) + TENT.trimStart() + chunk.slice(to + end.length);
  return true;
}
