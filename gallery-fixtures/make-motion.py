"""Create the transparent gallery animations and their static posters."""
from math import cos, pi, sin
from pathlib import Path
from PIL import Image, ImageDraw

HERE = Path(__file__).parent
SIZE = (112, 64)
PALETTE = [0, 0, 0, 23, 55, 74, 164, 220, 232, 102, 158, 177, 220, 242, 245]
WAVE_COLORS = [55, 90, 106, 92, 136, 153, 125, 179, 196, 159, 217, 232, 220, 242, 245]
DURATION_MS = 50
DITHER = ((0, 8, 2, 10), (12, 4, 14, 6), (3, 11, 1, 9), (15, 7, 13, 5))


def stroke(draw, points, color=2, width=4):
    draw.line(points, fill=1, width=width + 4, joint='curve')
    draw.line(points, fill=color, width=width, joint='curve')


def chevron(draw, x, color=2):
    stroke(draw, [(x, 20), (x + 12, 32), (x, 44)], color)


def guide(image, position):
    tip = 73 + round(14 * position)
    center = image.height // 2
    upper = Image.new('P', (image.width, center))
    draw = ImageDraw.Draw(upper)
    for color, width in [(1, 8), (2, 4)]:
        draw.rectangle((22, center - width // 2, tip, center - 1), fill=color)
        draw.line([(tip - 13, center - 13), (tip, center)], fill=color, width=width)
    image.paste(upper, (0, 0))
    image.paste(upper.transpose(Image.Transpose.FLIP_TOP_BOTTOM), (0, center))


def double(draw, position):
    chevron(draw, 28 + round(14 * position), 3)
    chevron(draw, 55 + round(19 * position))


def track(draw, position):
    draw.rounded_rectangle((14, 26, 98, 38), radius=6, fill=1)
    draw.rounded_rectangle((18, 30, 94, 34), radius=2, fill=3)
    left = 20 + round(50 * position)
    draw.rounded_rectangle((left, 24, left + 22, 40), radius=8, fill=1)
    draw.rounded_rectangle((left + 3, 27, left + 19, 37), radius=5, fill=4)


def cards(draw, position):
    offset = round(10 * position)
    for x, color in [(26 + offset, 3), (54 + offset, 2)]:
        draw.rounded_rectangle((x, 17, x + 24, 47), radius=5, fill=1)
        draw.rounded_rectangle((x + 3, 20, x + 21, 44), radius=3, outline=color, width=3)
    stroke(draw, [(87 + offset, 27), (91 + offset, 32), (87 + offset, 37)], 4, 3)


def steps(draw, position):
    for i, x in enumerate((25, 50, 75)):
        emphasis = max(0, 1 - abs(position * 2 - i))
        radius = 4 + round(5 * emphasis)
        draw.ellipse((x - radius - 2, 30 - radius, x + radius + 2, 34 + radius), fill=1)
        draw.ellipse((x - radius, 32 - radius, x + radius, 32 + radius), fill=4 if emphasis > .45 else 3)
    stroke(draw, [(92, 26), (98, 32), (92, 38)], 2, 3)


def wave_frame(count, frame):
    image = Image.new('P', SIZE, 0)
    image.putpalette(PALETTE + WAVE_COLORS)
    spacing = 23 if count == 4 else 26
    left = (SIZE[0] - spacing * (count - 1) - 13) // 2
    target = image.load()
    for i in range(count):
        age = (frame - 2 - i * 6) % 38
        strength = sin(pi * age / 18) * (1 - .16 * i) if age < 18 else 0
        color = 5 + round(4 * strength)
        coverage = round(16 * (.22 + .78 * strength))
        mark = Image.new('P', (23, 31), 0)
        stroke(ImageDraw.Draw(mark), [(4, 4), (17, 15), (4, 26), (4, 4)], color, 3)
        pixels = mark.load()
        # GIF supports binary transparency. Dither the fade so it works on both reading themes.
        for y in range(mark.height):
            for x in range(mark.width):
                if pixels[x, y] and DITHER[y % 4][x % 4] < coverage:
                    target[left + i * spacing + x - 4, y + 17] = pixels[x, y]
    return image


def save(name, frames, poster=None):
    frames[0].save(HERE / (name + '.gif'), save_all=True, append_images=frames[1:],
                   duration=DURATION_MS, loop=0, transparency=0, disposal=2, optimize=True)
    with Image.open(HERE / (name + '.gif')) as image:
        image.seek(0 if poster is None else poster)
        image.convert('RGBA').save(HERE / (name + '.png'), optimize=True)


def main():
    for motion in (guide, double, track, cards, steps):
        frames = []
        for frame in range(28):
            image = Image.new('P', SIZE, 0)
            image.putpalette(PALETTE)
            position = (1 - cos(2 * pi * frame / 28)) / 2
            if motion is guide:
                guide(image, position)
            else:
                motion(ImageDraw.Draw(image), position)
            frames.append(image)
        save(motion.__name__, frames)
    for count in (3, 4):
        save(f'wave{count}', [wave_frame(count, frame) for frame in range(38)], poster=10)


if __name__ == '__main__':
    main()
