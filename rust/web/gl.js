// The WebGL2 calls src/gl.rs imports. Handles are indexes into `things`. Nothing here allocates per frame.
export function makeGL(canvas, memory) {
  const gl = canvas.getContext('webgl2', { alpha: false, depth: false, stencil: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const things = [null], put = (x) => things.push(x) - 1, locs = [];
  let F = new Float32Array(0), U = new Uint8Array(0);
  const fresh = () => { if (F.buffer !== memory().buffer) { F = new Float32Array(memory().buffer); U = new Uint8Array(memory().buffer); } };
  const str = (p, n) => { fresh(); return new TextDecoder().decode(U.subarray(p, p + n)); };
  const tex = (target, repeat, linear = true) => {
    const t = gl.createTexture(); gl.bindTexture(target, t);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, linear ? gl.LINEAR : gl.NEAREST); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(target, gl.TEXTURE_WRAP_T, repeat === 2 ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return t;
  };
  const errors = [], compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  gl.depthFunc(gl.LEQUAL); gl.blendColor(0, 0, 0, 0.35); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); gl.disable(gl.DITHER);
  const imports = {
    program(vp, vn, fp, fn) {
      const p = gl.createProgram(), a = [compile(gl.VERTEX_SHADER, str(vp, vn)), compile(gl.FRAGMENT_SHADER, str(fp, fn))];
      for (const s of a) gl.attachShader(p, s); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) errors.push(a.map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p));
      return put(p);
    },
    use_program(p) { gl.useProgram(things[p]); },
    location(p, s, n) { const name = str(s, n); return locs.push(gl.getUniformLocation(things[p], name) ?? gl.getUniformLocation(things[p], name + '[0]')) - 1; },
    uniform(l, kind, p, n) {
      fresh(); const at = p >> 2, loc = locs[l]; if (!loc) return;
      if (kind === 16) gl.uniformMatrix4fv(loc, false, F, at, n); else if (kind === 4) gl.uniform4fv(loc, F, at, n); else if (kind === 3) gl.uniform3fv(loc, F, at, n);
      else if (kind === 2) gl.uniform2fv(loc, F, at, n); else if (kind === 1) gl.uniform1fv(loc, F, at, n); else gl.uniform1i(loc, F[at]);
    },
    buffer(target, p, n) { fresh(); gl.bindVertexArray(null); const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, U, gl.STATIC_DRAW, p, n); return put(b); },
    vao(index) { const v = gl.createVertexArray(); gl.bindVertexArray(v); if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, things[index]); return put(v); },
    bind_vao(v) { gl.bindVertexArray(things[v]); },
    attrib(b, slot, size, kind, stride, off, inst) {
      gl.bindBuffer(gl.ARRAY_BUFFER, things[b]); gl.enableVertexAttribArray(slot);
      if (kind === 3) gl.vertexAttribIPointer(slot, size, gl.UNSIGNED_BYTE, stride, off); else gl.vertexAttribPointer(slot, size, [gl.FLOAT, gl.BYTE, gl.UNSIGNED_BYTE][kind], kind > 0, stride, off);
      gl.vertexAttribDivisor(slot, inst);
    },
    colour_target(w, h, repeat) {
      const t = tex(gl.TEXTURE_2D, repeat); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return put({ kind: gl.TEXTURE_2D, t: [t], f });
    },
    surface_arrays(size, layers) {
      const t = [0, 1].map(() => {
        const x = tex(gl.TEXTURE_2D_ARRAY, 2); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(size) + 1, gl.RGBA8, size, size, layers);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (aniso) gl.texParameteri(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); return x;
      });
      return put({ kind: gl.TEXTURE_2D_ARRAY, t, f: gl.createFramebuffer(), layered: true });
    },
    shadow_array(size, layers) {
      const t = tex(gl.TEXTURE_2D_ARRAY, 0); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, size, size, layers);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      return put({ kind: gl.TEXTURE_2D_ARRAY, t: [t], f: gl.createFramebuffer(), depth: true });
    },
    scene_target(w, h, samples) {
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); const most = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)[0] ?? 0;
      const r = [[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([fmt, at]) => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(samples, most), fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b); return b; });
      return put({ f, r });
    },
    target(id, layer, w, h) {
      const x = things[id]; gl.bindFramebuffer(gl.FRAMEBUFFER, x ? x.f : null); gl.viewport(0, 0, w, h);
      if (x?.layered) { x.t.forEach((t, i) => gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, t, 0, layer)); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); }
      if (x?.depth) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, x.t[0], 0, layer); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
    },
    scissor(x, w, h) { if (w) { gl.enable(gl.SCISSOR_TEST); gl.scissor(x, 0, w, h); } else gl.disable(gl.SCISSOR_TEST); },
    finish_mips(id) { for (const t of things[id].t) { gl.bindTexture(things[id].kind, t); gl.generateMipmap(things[id].kind); } },
    resolve(from, to, w, h) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, things[from].f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, things[to].f); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    },
    texture(unit, id, which) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(things[id].kind, things[id].t[which]); },
    release(id) { const x = things[id]; if (!x) return; gl.deleteFramebuffer(x.f); x.t?.forEach((t) => gl.deleteTexture(t)); x.r?.forEach((r) => gl.deleteRenderbuffer(r)); things[id] = null; },
    state(b) { b & 1 ? gl.enable(gl.DEPTH_TEST) : gl.disable(gl.DEPTH_TEST); gl.depthMask(!!(b & 2)); b & 4 ? gl.enable(gl.BLEND) : gl.disable(gl.BLEND); },
    clear() { gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); },
    draw_indexed(first, n) { gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, first * 4); },
    draw_triangles(n) { gl.drawArrays(gl.TRIANGLES, 0, n); },
    draw_strips(n, inst) { gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, n, inst); },
  };
  // GPU time of recent frames, where the browser offers it. -1 when there is no new number.
  const T = gl.getExtension('EXT_disjoint_timer_query_webgl2'), pool = T ? [0, 1, 2, 3].map(() => gl.createQuery()) : [], waiting = []; let open = false;
  const timer = {
    start() { if (pool.length) { waiting.push(pool.pop()); gl.beginQuery(T.TIME_ELAPSED_EXT, waiting.at(-1)); open = true; } },
    stop() { if (open) { gl.endQuery(T.TIME_ELAPSED_EXT); open = false; } },
    read() { if (!waiting.length || !gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) return -1; const q = waiting.shift(), ns = gl.getQueryParameter(q, gl.QUERY_RESULT); pool.push(q); return gl.getParameter(T.GPU_DISJOINT_EXT) ? -1 : ns / 1e6; },
  };
  return { gl, imports, errors, timer };
}
