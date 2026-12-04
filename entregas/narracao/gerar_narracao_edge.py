"""
Gera a narração do pitch com voz neural (edge-tts) e sincroniza com o vídeo e as legendas.

Uso (no terminal do VS Code, dentro da pasta do projeto):
    pip install edge-tts imageio-ffmpeg
    python entregas/narracao/gerar_narracao_edge.py
    python entregas/narracao/gerar_narracao_edge.py --voz pt-BR-FranciscaNeural

Resultado: entregas/VisioLastro-Pitch-1min.mp4 (substitui o vídeo anterior).
Precisa de internet: a voz é gerada pelo serviço de fala da Microsoft.
"""
import argparse
import asyncio
import re
import subprocess
import sys
from pathlib import Path

import edge_tts
import imageio_ffmpeg

PASTA = Path(__file__).resolve().parent
VIDEO = PASTA / 'video-legendado-sem-audio.mp4'   # vídeo com legendas já embutidas
TRILHA = PASTA / 'trilha.m4a'                      # música de fundo
SAIDA = PASTA.parent / 'VisioLastro-Pitch-1min.mp4'
TEMP = PASTA / 'temp'
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

# Falas com início e fim (segundos), iguais às legendas do vídeo
ROTEIRO = [
    (0.3, 5.3, 'Na paletização automatizada, a máquina trabalha sozinha.'),
    (5.5, 10.3, 'Mas o operador precisa entender, num olhar, o que está acontecendo.'),
    (10.6, 15.3, 'Apresentamos o Lastro Automação, da VisioLastro.'),
    (15.6, 20.9, 'Um painel web que mostra o status da célula: em operação, parada ou em falha.'),
    (21.1, 26.8, 'Caixas paletizadas, quantas faltam, ritmo e disponibilidade, comparados com a meta.'),
    (27.1, 32.8, 'O palete aparece em 3D, camada por camada, com a próxima posição destacada.'),
    (33.1, 39.3, 'Quando ocorre uma falha, a tela inteira avisa: causa, ação recomendada e reconhecimento.'),
    (39.6, 45.3, 'Se os dados param de chegar, o painel alerta: sem comunicação. Nada de número congelado.'),
    (45.6, 50.8, 'Feito só com HTML, CSS e JavaScript: funciona offline e não comanda a máquina.'),
    (51.1, 55.8, 'E já está pronto para dados reais, via OPC UA, Node-RED e WebSocket.'),
    (56.1, 59.6, 'Lastro Automação. Enxergue cada camada.'),
]

# Ajustes de pronúncia (só no áudio; a legenda continua igual)
PRONUNCIA = {'VisioLastro': 'Vísio Lastro', 'OPC UA': 'ó pê cê u á', '3D': 'três dê'}


def falar(texto):
    for original, falado in PRONUNCIA.items():
        texto = texto.replace(original, falado)
    return texto


def duracao(arquivo):
    # Lê a duração do arquivo a partir da saída do ffmpeg
    proc = subprocess.run([FFMPEG, '-i', str(arquivo)], capture_output=True, text=True)
    m = re.search(r'Duration: (\d+):(\d+):([\d.]+)', proc.stderr)
    return int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])


async def gerar_falas(voz, velocidade):
    TEMP.mkdir(exist_ok=True)
    arquivos = []
    for i, (inicio, fim, texto) in enumerate(ROTEIRO):
        destino = TEMP / f'fala_{i:02d}.mp3'
        await edge_tts.Communicate(falar(texto), voz, rate=velocidade).save(str(destino))
        d = duracao(destino)
        janela = fim - inicio
        fator = max(1.0, d / janela)  # acelera só se a fala não couber no tempo da legenda
        print(f'  {i + 1:02d}. {d:4.1f} s (janela {janela:.1f} s){"  acelerada %.2fx" % fator if fator > 1 else ""}')
        arquivos.append((inicio, destino, fator))
    return arquivos


def montar_video(falas):
    entradas = ['-i', str(VIDEO), '-i', str(TRILHA)]
    filtros = []
    for i, (inicio, arquivo, fator) in enumerate(falas):
        entradas += ['-i', str(arquivo)]
        atraso = int(inicio * 1000)
        filtros.append(f'[{i + 2}:a]aresample=48000,atempo={fator:.3f},adelay={atraso}|{atraso},volume=1.5[f{i}]')
    filtros.append('[1:a]aresample=48000,volume=0.35[m]')
    mistura = ''.join(f'[f{i}]' for i in range(len(falas))) + '[m]'
    filtros.append(f'{mistura}amix=inputs={len(falas) + 1}:normalize=0,alimiter=limit=0.95,atrim=0:60[a]')
    comando = [FFMPEG, '-y', '-loglevel', 'error', *entradas, '-filter_complex', ';'.join(filtros),
               '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
               '-shortest', '-movflags', '+faststart', str(SAIDA)]
    subprocess.run(comando, check=True)


def main():
    parser = argparse.ArgumentParser(description='Narração neural do pitch (edge-tts)')
    parser.add_argument('--voz', default='pt-BR-AntonioNeural', help='pt-BR-AntonioNeural ou pt-BR-FranciscaNeural')
    parser.add_argument('--velocidade', default='+0%', help='ex.: +5%% para falar mais rápido')
    args = parser.parse_args()

    if not VIDEO.exists() or not TRILHA.exists():
        sys.exit('Arquivos do vídeo não encontrados na pasta entregas/narracao.')

    print(f'Gerando falas com a voz {args.voz}...')
    falas = asyncio.run(gerar_falas(args.voz, args.velocidade))
    print('Sincronizando com o vídeo e as legendas...')
    montar_video(falas)
    print(f'Pronto: {SAIDA}')


if __name__ == '__main__':
    main()
