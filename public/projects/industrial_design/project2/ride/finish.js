// The reflection probe contains the actual ZO district. Project the nearby
// lamp field onto glossy surfaces too, so highlights travel over each panel
// in world space as it passes a street light, without re-rendering six views.
export function finish(material,lights,intensity=1){
  material.onBeforeCompile=shader=>{
    shader.uniforms.streetField={value:lights.field}
    shader.uniforms.dusk=lights.night
    shader.uniforms.polish={value:intensity}
    shader.vertexShader='varying vec3 streetP;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 placed=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        placed=instanceMatrix*placed;
      #endif
      streetP=(modelMatrix*placed).xyz;`)
    shader.fragmentShader='varying vec3 streetP; uniform sampler2D streetField; uniform float dusk,polish;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 V=normalize(cameraPosition-streetP);
      vec3 N=inverseTransformDirection(normal,viewMatrix);
      vec3 R=reflect(-V,N);
      float rim=pow(1.-max(0.,dot(N,V)),3.);
      float pool=texture2D(streetField,streetP.xz/384.+.5).r;
      vec2 projected=streetP.xz+R.xz*max(0.,5.05-streetP.y)/max(.13,R.y);
      float bulb=texture2D(streetField,projected/384.+.5).r;
      float highlight=pow(bulb,12.)*smoothstep(.02,.31,R.y);
      float reflectedSky=smoothstep(-.08,.64,R.y);
      vec3 ambient=mix(vec3(.022,.06,.088),vec3(.23,.57,.83),reflectedSky);
      outgoingLight+=diffuseColor.rgb*vec3(1.04,.61,.3)*dusk*pool;
      outgoingLight+=polish*(ambient*(.043+.34*rim)+vec3(1.,.53,.24)*dusk*(highlight*1.7+rim*pool*.43));
      #include <opaque_fragment>`)
  }
}
