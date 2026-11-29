"""Assemble les images d'une scène en GIF qui boucle, avec une palette commune (pas de scintillement entre images)."""
import sys, glob, os
from PIL import Image
dossier, scene, sortie = sys.argv[1:4]
images = [Image.open(f).convert('RGB') for f in sorted(glob.glob(os.path.join(dossier, f'{scene}-*.png')))]
# une palette unique, tirée d'une mosaïque de toutes les images
mosaique = Image.new('RGB', (images[0].width, images[0].height * len(images)))
for i, im in enumerate(images): mosaique.paste(im, (0, i * im.height))
palette = mosaique.quantize(colors=96, method=Image.Quantize.MEDIANCUT)
cadres = [im.quantize(palette=palette, dither=Image.Dither.NONE) for im in images]
cadres[0].save(sortie, save_all=True, append_images=cadres[1:], duration=80, loop=0, optimize=True, disposal=1)
print(scene, f'{os.path.getsize(sortie) // 1024} Ko')
