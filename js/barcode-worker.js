/* global importScripts, ZXing */
importScripts('../vendor/food-scan/zxing.min.js');
self.onmessage=({data:{payload}})=>{
  try {
    const {width,height,data}=payload;
    const luminance=new Uint8ClampedArray(width*height);
    for(let i=0;i<luminance.length;i++)luminance[i]=(data[i*4]+2*data[i*4+1]+data[i*4+2])/4;
    const hints=new Map([[ZXing.DecodeHintType.TRY_HARDER,true],
      [ZXing.DecodeHintType.POSSIBLE_FORMATS,[ZXing.BarcodeFormat.EAN_13,ZXing.BarcodeFormat.EAN_8,ZXing.BarcodeFormat.UPC_A,ZXing.BarcodeFormat.UPC_E]]]);
    function decode(pixels,w,h){
      const source=new ZXing.RGBLuminanceSource(pixels,w,h);
      return new ZXing.MultiFormatReader().decode(new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(source)),hints).getText();
    }
    let code;
    try{code=decode(luminance,width,height);}
    catch{
      const rotated=new Uint8ClampedArray(luminance.length);
      for(let y=0;y<height;y++)for(let x=0;x<width;x++)rotated[x*height+height-1-y]=luminance[y*width+x];
      code=decode(rotated,height,width);
    }
    self.postMessage({status:'resolve',data:code});
  }catch{self.postMessage({status:'reject',data:'No barcode found. Type the number under the barcode.'});}
};
