set -e
mkdir -p /tmp/unloqframes
blender -b -t 8 -P art/clips.py > /tmp/unloqclips.log 2>&1
for f in desk phone speaker; do
 ffmpeg -v error -y -framerate 14 -i "/tmp/unloqframes/$f%03d.png" -filter_complex "[0:v]split[x][y];[x]drawbox=c=0x191b20:t=fill:replace=1[bg];[bg][y]overlay=shortest=1:format=auto,format=yuv420p,split[a][b];[b]reverse[c];[a][c]concat=n=2:v=1:a=0" -c:v libx264 -crf 18 -preset fast -movflags +faststart "dist/$f.mp4"
done
