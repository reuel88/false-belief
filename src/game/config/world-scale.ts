// Body height describes artwork; detection height preserves the crouched cover sample.
/** World units are metres: one navigation tile is one metre. */
export const WORLD_SCALE={metresPerTile:1,pixelsPerMetre:32,wallHeight:2.6,wallCutawayHeight:1,doorHeight:2.1,doorWidth:1,standingHeight:1.75,crouchingHeight:1.2,crouchingDetectionHeight:.7,bodyRadius:9/32} as const;
export const OBJECT_DIMENSIONS={
 chair:{width:.5,length:.5,height:.9,seatHeight:.45},
 desk:{width:1,length:1,height:.75},
 counter:{width:1,length:1,height:1.1},
 cabinet:{width:1,length:1,height:2.1},
 car:{width:2,length:4,height:1.3},
} as const;
export const metresToPixels=(metres:number)=>metres*WORLD_SCALE.pixelsPerMetre;
