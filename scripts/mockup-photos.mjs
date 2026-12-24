// Genera el índice de fotos de fondo del estudio de mockups (/admin/mockups).
//
//   node scripts/mockup-photos.mjs
//
// Las fotos son de Unsplash y las sirve Lorem Picsum (picsum.photos), que da
// cada una al tamaño que se le pida y no necesita clave. Aquí no se guarda
// ninguna: el índice lleva su número, su autor, su tamaño, los colores que más
// ocupan y de qué es. La selección está hecha a mano: solo las que sirven de
// fondo, sin gente en primer plano, ni marcas, ni mesas de trabajo.

import { writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { hexToOklab, oklabToHex } from '../src/lib/mockup/color.ts'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'lib', 'mockup', 'photos.json')
/** Colores que se guardan de cada foto. */
const COLORS = 4
const AT_ONCE = 16

/** Temas de `PHOTO_THEMES` (src/lib/mockup/photos.ts) y las fotos de cada uno. */
const PICKS = {
  sea: '10 12 13 14 16 37 44 47 51 74 92 100 108 124 126 135 144 147 154 176 179 194 199 213 215 218 264 266 268 269 270 271 273 275 279 280 295 323 347 350 356 362 372 374 384 385 404 421 440 457 461 467 483 485 501 516 521 552 574 581 588 603 606 608 609 610 612 614 615 626 640 641 643 653 658 675 689 700 702 715 716 717 732 756 774 787 788 846 848 849 851 852 853 865 871 875 881 890 896 900 907 912 913 914 941 947 950 962 969 970 973 986 989 990 994 1019 1038 1041 1049 1050 1052 1053 1055 1057 1061 1069 1083',
  lake: '11 15 128 172 235 293 381 412 434 450 466 477 481 507 509 512 557 569 573 575 637 773 813 867 873 879 894 916 928 938 980 1015 1035 1039 1043 1044 1051',
  mountain: '11 29 46 54 66 67 79 128 136 191 198 231 235 243 287 293 296 327 353 368 377 379 381 386 393 406 426 432 434 443 450 458 461 465 474 475 482 484 507 510 511 519 523 538 544 547 558 563 565 566 572 574 575 599 651 658 664 676 678 684 688 702 731 772 773 779 780 806 809 814 830 866 872 873 894 902 905 906 909 910 918 927 929 930 931 961 966 980 984 988 1000 1015 1016 1018 1036 1043 1045 1057',
  snow: '29 182 188 296 300 327 377 393 423 465 512 538 558 559 565 571 572 676 684 730 866 905 906 964 971 1000 1036 1052',
  forest: '10 15 17 28 70 81 83 95 127 190 216 229 243 254 289 324 335 339 340 353 412 423 424 466 471 472 476 478 498 518 543 553 559 560 562 568 569 570 571 600 630 634 648 650 666 704 730 767 776 795 805 810 876 877 878 879 919 922 923 924 925 932 944 957 989 1023 1037 1039 1040 1063',
  field: '18 62 89 93 98 107 109 110 112 116 151 165 170 187 198 206 228 241 251 255 277 287 313 330 347 387 388 413 458 459 468 479 480 487 492 542 649 695 699 717 784 791 807 808 886 915 921 955 984 988 993',
  plants: '25 98 106 107 140 152 159 167 189 301 309 400 517 631 645 652 696 738 789 803 844 940 958 971 976 977 1023',
  dunes: '46 141 184 185 196 247 261 314 525 564 727 796 829 831 884 1016 1032',
  sky: '54 114 130 165 213 258 294 328 383 430 479 547 583 586 641 698 705 723 733 741 833 847 872 875 876 888 902 987 990 1019 1056 1064',
  sunset: '62 109 110 206 213 265 270 289 294 313 320 330 362 368 385 388 392 408 413 417 427 432 440 459 476 499 501 505 516 547 551 583 586 641 643 645 654 664 667 675 689 695 705 715 721 756 765 769 787 788 791 794 857 865 866 867 896 900 902 918 950 962 985 987 991 992 994 1026 1037 1055 1067',
  night: '83 120 122 149 232 249 351 352 391 496 505 537 545 556 579 594 654 681 683 721 723 724 765 769 799 825 827 828 831 857 869 884 901 903 907 911 959 967 974 981 992 1022 1042 1075 1078',
  fog: '11 44 70 95 100 172 194 220 228 229 243 255 279 282 293 313 344 353 421 423 439 443 457 465 467 472 481 500 510 543 544 599 630 634 650 693 722 731 744 760 779 780 784 807 809 810 813 830 842 868 877 878 880 886 909 922 923 925 926 927 929 931 932 943 965 966 988 989 991 993 1028 1045',
  city: '57 122 188 212 214 234 238 249 257 283 288 290 299 320 322 344 351 354 369 371 376 382 391 392 397 398 405 408 410 411 417 420 430 436 439 441 448 496 500 503 520 545 554 579 623 693 703 736 737 740 743 744 760 799 826 857 860 862 864 868 898 939 945 946 947 965 972 979 985 1029 1031 1047 1048 1065 1067 1075',
  geometric: '134 153 276 315 358 396 418 444 503 508 524 546 554 576 618 620 621 639 642 677 679 682 739 781 840 855 860 887 893 936 942 945 949 951 952 953 954 972 983 1031 1033 1048 1058 1076 1078 1081',
  abstract: '56 114 137 171 223 345 352 564 579 615 721 848 893 901 930 933 959 967 1002 1022 1032 1042 1069 1079',
  texture: '72 92 123 126 143 240 307 329 384 609 614 615 698 716 766 796 811 844 848 912 915 924 930 933 940 951 955 958 960 1002 1023 1032 1038 1053 1054 1058 1073 1080',
  minimal: '108 114 124 130 131 135 141 172 185 194 255 258 264 266 269 275 279 280 300 313 383 385 387 427 439 457 465 467 496 500 505 594 620 626 637 641 677 682 721 727 728 732 733 738 739 743 765 769 774 796 805 813 833 842 847 848 852 853 855 886 909 913 922 926 941 942 954 965 992 994 1052 1055 1068 1081 1083',
  road: '17 182 191 197 204 216 265 278 314 316 335 339 352 379 474 478 518 519 521 549 551 563 576 606 650 667 688 767 772 842 944 964 1026 1063',
}

async function get(url, read) {
  for (let left = 3; ; left--) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(20000) })
      if (!response.ok) throw new Error(`${response.status} en ${url}`)
      return await read(response)
    } catch (error) {
      if (left === 1) throw error
    }
  }
}

/**
 * Los colores de una foto, del que más ocupa al que menos. Se agrupan en OKLab,
 * donde la distancia es la que ve el ojo; cada grupo nuevo empieza en el punto
 * más alejado de los que ya hay, así que el resultado es siempre el mismo.
 */
function mainColors(pixels) {
  const labs = []
  for (let i = 0; i < pixels.length; i += 3) labs.push(hexToOklab(`#${pixels.subarray(i, i + 3).toString('hex')}`))
  const gap = (x, y) => (x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2
  const mean = (group) => [0, 1, 2].map((k) => group.reduce((sum, lab) => sum + lab[k], 0) / group.length)
  let centers = [mean(labs)]
  const nearest = (lab) => centers.reduce((best, c, i) => (gap(lab, c) < gap(lab, centers[best]) ? i : best), 0)
  while (centers.length < COLORS) centers.push(labs.reduce((far, lab) => (gap(lab, centers[nearest(lab)]) > gap(far, centers[nearest(far)]) ? lab : far)))
  let groups = []
  for (let round = 0; round < 12; round++) {
    groups = centers.map(() => [])
    for (const lab of labs) groups[nearest(lab)].push(lab)
    groups = groups.filter((g) => g.length > 0)
    centers = groups.map(mean)
  }
  return centers.map((center, i) => ({ center, size: groups[i].length })).sort((a, b) => b.size - a.size)
}

const themes = Object.keys(PICKS)
const themesOf = new Map()
for (const [i, theme] of themes.entries()) {
  for (const id of PICKS[theme].split(' ').map(Number)) themesOf.set(id, (themesOf.get(id) ?? '') + String.fromCharCode(97 + i))
}

const catalog = new Map()
await Promise.all(Array.from({ length: 10 }, (_, i) => get(`https://picsum.photos/v2/list?page=${i + 1}&limit=100`, (r) => r.json()).then((list) => list.forEach((photo) => catalog.set(Number(photo.id), photo)))))

const queue = [...themesOf.keys()].sort((a, b) => a - b)
const rows = []
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let id; (id = queue.shift()) !== undefined; ) {
      const photo = catalog.get(id)
      if (!photo) throw new Error(`La foto ${id} ya no está en Lorem Picsum`)
      const small = await get(`https://picsum.photos/id/${id}/96/64.jpg`, async (r) => Buffer.from(await r.arrayBuffer()))
      const pixels = await sharp(small).resize(48, 32).removeAlpha().raw().toBuffer()
      const colors = mainColors(pixels).map(({ center }) => oklabToHex(center).slice(1)).join('')
      rows.push([id, photo.url.split('/').at(-1), photo.author, photo.width, photo.height, colors, themesOf.get(id)])
    }
  }),
)
rows.sort((a, b) => a[0] - b[0])
await writeFile(OUT, `{\n"themes": ${JSON.stringify(themes)},\n"photos": [\n${rows.map((row) => JSON.stringify(row)).join(',\n')}\n]\n}\n`)
console.log(`${rows.length} fotos en ${OUT}`)
