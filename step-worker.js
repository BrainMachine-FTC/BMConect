/* Loads the separate OCCT WebAssembly module and triangulates a STEP file. */
self.onmessage = async ({ data }) => {
  try {
    importScripts(data.script);
    const occt = await self.occtimportjs({ locateFile: () => data.wasm });
    const result = occt.ReadStepFile(new Uint8Array(data.buffer), null);
    if (!result.success || !result.meshes.length) throw new Error("O STEP não contém um modelo 3D legível.");
    const transfers = [];
    const meshes = result.meshes.map((mesh) => {
      const positions = Float32Array.from(mesh.attributes.position.array);
      const normals = mesh.attributes.normal ? Float32Array.from(mesh.attributes.normal.array) : null;
      const indices = Uint32Array.from(mesh.index.array);
      transfers.push(positions.buffer, indices.buffer);
      if (normals) transfers.push(normals.buffer);
      return { positions, normals, indices, color: mesh.color };
    });
    self.postMessage({ meshes }, transfers);
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "Não foi possível ler o STEP." });
  }
};
