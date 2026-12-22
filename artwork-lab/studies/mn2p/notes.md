# MN2P selectorized hip thrust

[Pose sheet](../../comparisons/mn2p/sheet.png) · [Motion and file manifest](../../comparisons/mn2p/views.json) · [Bindings](bindings.json)

[Technogym](https://www.technogym.com/en-INT/product/selection-900-hip-thrust_MN2P.html) · [Selection catalog](https://www.technogym.com/marketing-support/services/DirectFileDownload.php?token=FED0A3EF-1AB0-40AC-860C-AEE74F6EA9B3#page=58)

The MN2P study uses a covered lateral stack, a compact rotating hip restraint, an inclined shoulder support and a two-slope platform. One start setting is shown. The six position holes, 515 mm lever and stack displacement illustrate the mechanism. Internal pulley routing is simplified. The far side cam is partly obscured by the moving figure.

The seated rig and contact solver are shared with MG80. They hold the shoes and shoulder support fixed while fitting the lever and handles to the moving pelvis. The manifest records 101 motion samples and five mesh checks including pad, shoulder, sole and hand contact. Three transparent exports and two 1536 px masters passed size, alpha and duplicate checks with a three-pixel minimum border. Inspected both poses down to 48 px. Rebuild with `node artwork-lab/studies/build.mjs mn2p`.
