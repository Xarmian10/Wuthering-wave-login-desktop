cbuffer Frame : register(b0) {
    float4 u_params; // animation seconds, render width, render height, scene index
    float4 u_light;  // dawn, day, dusk, night
    float4 u_blend;
    float4 u_tide;
    float4 u_waveClock;
    float4 u_waveBand;
    float4 u_wave;
};
