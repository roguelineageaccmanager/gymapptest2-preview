import {ready,tensor3d,tensor4d,tensor1d,tidy,concat,maxPool,conv2d,add,relu,mean,softmax} from '../vendor/meal/cpu.js';
import {suggestedFood} from './domain/meal-scanner.js';

self.onmessage = async ({data}) => {
  try {
    await ready();
    const response = await fetch(new URL('../vendor/meal/squeezenet11.bin',import.meta.url));
    if (!response.ok) throw Error('Model unavailable');
    const weights = new Float32Array(await response.arrayBuffer());
    const pixels = new Float32Array(224 * 224 * 3);
    const means = [0.485,0.456,0.406], deviations = [0.229,0.224,0.225];
    for (let p = 0; p < pixels.length / 3; p++) {
      for (let c = 0; c < 3; c++) pixels[p*3+c] = (data[p*4+c]/255-means[c])/deviations[c];
    }
    const result = tidy(() => {
      let offset = 0;
      function take(count) {
        const part = weights.subarray(offset,offset+count);
        offset += count;
        return part;
      }
      function layer(x, channels, kernel, stride=1, padding='same') {
        const depth = x.shape[2];
        const w = tensor4d(take(kernel*kernel*depth*channels),[kernel,kernel,depth,channels]);
        return relu(add(conv2d(x,w,stride,padding),tensor1d(take(channels))));
      }
      let x = layer(tensor3d(pixels,[224,224,3]),64,3,2,'valid');
      for (const [i,width] of [16,16,32,32,48,48,64,64].entries()) {
        if ([0,2,4].includes(i)) x = maxPool(x,3,2,'valid');
        const squeezed = layer(x,width,1);
        x = concat([layer(squeezed,width*4,1),layer(squeezed,width*4,3)],2);
      }
      const scores = softmax(mean(layer(x,1000,1),[0,1])).dataSync();
      if (offset !== weights.length) throw Error('Unexpected model dimensions');
      return suggestedFood(scores);
    });
    self.postMessage({food:result});
  } catch {
    self.postMessage({error:true});
  }
};
