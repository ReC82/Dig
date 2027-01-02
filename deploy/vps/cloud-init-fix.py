#!/usr/bin/env python3
"""cloud-init en échec sur « bootcmd » (#140) : l'hébergeur fait relancer SSH à chaque démarrage, avant que SSH existe.

  sudo python3 -I cloud-init-fix.py check    lecture seule : cause, réseau, accès
  sudo python3 -I cloud-init-fix.py apply    cloud-init n'exécute plus ces commandes (un seul fichier ajouté)
  sudo python3 -I cloud-init-fix.py verify   après redémarrage : plus d'échec, même réseau, même accès
  sudo python3 -I cloud-init-fix.py undo     retire le fichier (effet au redémarrage suivant)

Ne touche ni au réseau, ni à SSH, ni aux données de cloud-init, n'efface aucune erreur et ne redémarre rien.
N'affiche jamais le contenu fourni par l'hébergeur : il peut contenir des secrets.
"""
import glob
import hashlib
import json
import os
import re
import shlex
import subprocess
import sys

DROPIN = '/etc/cloud/cloud.cfg.d/99-dig-sans-bootcmd.cfg'
STATE = '/var/lib/dig-cloud-init.json'
BOOT = '/proc/sys/kernel/random/boot_id'
LIST = 'cloud_init_modules'
UNITS = ['cloud-init-local.service', 'cloud-init.service', 'cloud-init-network.service', 'cloud-init-main.service', 'cloud-config.service', 'cloud-final.service']
WANT_SSH = {'permitrootlogin': 'no', 'passwordauthentication': 'no', 'kbdinteractiveauthentication': 'no'}

NET = re.compile(r'(?<![\w-])(ip|netplan|networkctl|route|ifup|ifdown|ifconfig|dhclient|dhcpcd|iptables|nft|ufw|resolvectl)(?![\w-])|/etc/(network|netplan|resolv)|systemd-(networkd|resolved)')
SSH = re.compile(r'sshd?(_config|\.service|\.socket)?(?![\w-])|PermitRootLogin|PasswordAuthentication', re.I)
PID = re.compile(r'\$\(\s*(cat\s+\S*sshd?\.pid|pgrep\s[^$`;|&()]*sshd?|pidof\s+sshd?)\s*\)')   # numéro du processus sshd
SECRET = re.compile(r'(?<![\w-])(chpasswd|passwd|usermod|useradd)(?![\w-])')
KEYWORDS = {'if', 'then', 'else', 'elif', 'do', 'while', 'until', '!', '{'}
NEUTRAL = {'true', ':', 'sleep', 'echo', 'exit', 'fi', 'done', '}', 'set'}
TOOLS = {'sed', 'systemctl', 'service', 'grep', 'cp', 'mv', 'rm', 'mkdir', 'touch', 'test', '[', 'tee', 'cat', 'printf', 'chmod', 'chown', 'awk', 'perl', 'kill', 'pkill', 'killall', 'ssh', 'sshd', 'invoke-rc.d'}


def segments(text):
    """Commandes simples d'une ligne shell, guillemets respectés."""
    text = PID.sub('sshd', text)
    lex = shlex.shlex(text, posix=True, punctuation_chars=True)
    lex.whitespace, lex.commenters = ' \t\r', ''
    out = [[]]
    for token in lex:
        if token == '\n' or re.fullmatch(r'[;|&()]+', token):
            out.append([])
        else:
            out[-1].append(token)
    return [s for s in out if s]


def classify(item):
    """ssh | neutre | réseau | mot de passe | autre : jamais le texte lui-même."""
    kinds = set()
    try:
        parts = [[str(x) for x in item]] if isinstance(item, list) else segments(str(item))
        if parts and os.path.basename(parts[0][0]) in ('sh', 'bash') and len(parts) == 1 and '-c' in parts[0][1:-1]:
            parts = segments(parts[0][-1])
    except ValueError:
        return {'autre'}
    for words in parts:
        while words and words[0] in KEYWORDS:
            words = words[1:]
        if not words:
            continue
        text, name = ' '.join(words), os.path.basename(words[0])
        if re.search(r'\$\(|`', text):
            kinds.add('autre')
        elif NET.search(text):
            kinds.add('réseau')
        elif SECRET.search(text):
            kinds.add('mot de passe')
        elif name in TOOLS and SSH.search(text):
            kinds.add('ssh')
        elif name in NEUTRAL or text == 'systemctl daemon-reload':
            kinds.add('neutre')
        else:
            kinds.add('autre')
    return kinds


def sh(*args):
    return subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, universal_newlines=True, check=False).stdout


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


def load(path):
    import yaml
    try:
        with open(path, encoding='utf-8') as f:
            data = yaml.safe_load(f)
        return data if isinstance(data, dict) else {}
    except FileNotFoundError:
        return {}


def base_modules():
    from cloudinit import util
    return util.read_conf_with_confd('/etc/cloud/cloud.cfg').get(LIST) or []


def name_of(module):
    return module[0] if isinstance(module, list) else module.get('name') if isinstance(module, dict) else module


def network():
    files = ''.join(p + open(p, encoding='utf-8').read() for p in sorted(glob.glob('/etc/netplan/*.yaml') + glob.glob('/etc/network/interfaces*') + glob.glob('/etc/network/interfaces.d/*')) if os.path.isfile(p))
    addresses = sorted(' '.join(l.split()[1:4]) for l in sh('ip', '-o', 'addr', 'show', 'scope', 'global').splitlines() if 'temporary' not in l)
    routes = sorted(re.sub(r' (expires|metric|pref) \S+', '', l).strip() for v in ('-4', '-6') for l in sh('ip', v, 'route', 'show', 'default').splitlines())
    return {'fichiers': digest(files), 'adresses': digest('\n'.join(addresses)), 'routes': digest('\n'.join(routes)), 'présent': bool(files and addresses and routes)}


def sshd():
    os.makedirs('/run/sshd', exist_ok=True)
    got = dict(l.split(' ', 1) for l in sh('sshd', '-T', '-C', 'user=root,host=x,addr=127.0.0.1').splitlines() if ' ' in l)
    return {k: got.get(k, '?') for k in WANT_SSH}


def failed_modules():
    """Modules en erreur au démarrage actuel : noms seulement."""
    try:
        with open('/run/cloud-init/status.json', encoding='utf-8') as f:
            stages = json.load(f)['v1']
    except (OSError, ValueError, KeyError):
        return None
    errors = [str(e) for s in stages.values() if isinstance(s, dict) for e in s.get('errors') or []]
    return sorted({(re.match(r"\W*'?([a-z_]{2,40})'?\W", e) or [None, 'inconnu'])[1] for e in errors})


def disabled_why(run='/run/cloud-init', marker='/etc/cloud/cloud-init.disabled', cmdline='/proc/cmdline'):
    """Pourquoi cloud-init ne s'est pas exécuté à ce démarrage : None (il s'exécute) | source | fichier | noyau | inconnu.

    « source » : son générateur n'a trouvé aucune configuration de l'hébergeur (code 1 de ds-identify), il n'y a donc rien à appliquer.
    """
    if not os.path.exists(f'{run}/disabled'):
        return None
    if os.path.exists(marker):
        return 'fichier'
    try:
        if 'cloud-init=disabled' in open(cmdline, encoding='utf-8').read():
            return 'noyau'
        log = open(f'{run}/cloud-init-generator.log', encoding='utf-8').read()
    except OSError:
        return 'inconnu'
    return 'source' if re.findall(r'ds-identify rc=(\d+)', log)[-1:] == ['1'] else 'inconnu'


WHY = {'fichier': 'par un fichier de /etc/cloud', 'noyau': 'par une option du noyau', 'inconnu': 'pour une raison non reconnue'}


class Report:
    bad = 0

    def line(self, ok, what, detail):
        print(f"{'ok' if ok else 'ATTENTION':<10}{what:<28}{detail}")
        self.bad += not ok
        return ok


def examine(r):
    configs = [load(f'/var/lib/cloud/instance/{n}') for n in ('cloud-config.txt', 'vendor2-cloud-config.txt', 'vendor-cloud-config.txt')]
    commands = [c for cfg in configs for c in cfg.get('bootcmd') or []]
    kinds = [classify(c) for c in commands]
    found = sorted(set().union(*kinds)) if kinds else []
    r.line(bool(commands) and set(found) <= {'ssh', 'neutre'}, 'commandes de l’hébergeur', f"{len(commands)} au démarrage, nature : {', '.join(found) or 'aucune'} (attendu : ssh seulement)")
    r.line(not any(LIST in c for c in configs), 'priorité du correctif', 'la configuration de l’hébergeur ne le contourne pas')
    net = network()
    r.line(net['présent'], 'réseau', 'configuration écrite sur le disque, adresse et route présentes')
    got = sshd()
    r.line(got == WANT_SSH, 'SSH effectif', 'root, mot de passe et clavier refusés' if got == WANT_SSH else 'le durcissement du socle n’est pas effectif')
    return net


def describe_failure():
    failed = failed_modules()
    units = [u for u in UNITS if sh('systemctl', 'is-failed', u).strip() == 'failed']
    return failed, units


def main(action):
    if action not in ('check', 'apply', 'verify', 'undo'):
        print(__doc__)
        return 2
    if os.geteuid() != 0:
        print('à lancer avec sudo', file=sys.stderr)
        return 2
    r = Report()
    boot = open(BOOT, encoding='utf-8').read().strip()
    if action == 'undo':
        if os.path.exists(DROPIN):
            os.remove(DROPIN)
        print('correctif retiré : configuration d’origine au prochain redémarrage')
        return 0
    if not os.path.isfile('/etc/cloud/cloud.cfg'):
        print('cloud-init absent : rien à corriger')
        return 2
    failed, units = describe_failure()
    if action == 'verify':
        if not os.path.exists(STATE) or not os.path.exists(DROPIN):
            print('correctif non posé : lancer apply', file=sys.stderr)
            return 2
        with open(STATE, encoding='utf-8') as f:
            before = json.load(f)
        r.line(boot != before['boot'], 'redémarrage', 'fait depuis le correctif' if boot != before['boot'] else 'pas encore fait : sudo reboot')
        off = disabled_why()
        ran = [u for u in UNITS if sh('systemctl', 'show', '-P', 'ExecMainStartTimestampMonotonic', u).strip() not in ('', '0')]
        if off == 'source':
            r.line(not units and not ran, 'cloud-init', 'inactif, sans échec : l’hébergeur ne présente plus sa configuration, rien à appliquer' if not units and not ran else f"état incohérent : {', '.join(units or ran)}")
        elif off:
            r.line(False, 'cloud-init', f'désactivé {WHY[off]}')
        else:
            r.line(failed == [] and not units, 'cloud-init', 'aucune erreur à ce démarrage' if failed == [] and not units else f"en échec : {', '.join((failed or []) + units) or 'état illisible'}")
            r.line(sh('cloud-init', 'status').strip() == 'status: done', 'état déclaré', sh('cloud-init', 'status').strip() or 'illisible')
        net = network()
        for k in ('fichiers', 'adresses', 'routes'):
            r.line(net[k] == before['net'][k], f'réseau : {k}', 'identique' if net[k] == before['net'][k] else 'différent d’avant')
        got = sshd()
        r.line(got == WANT_SSH, 'SSH effectif', 'root, mot de passe et clavier refusés' if got == WANT_SSH else 'le durcissement du socle n’est pas effectif')
        r.line('bootcmd' not in map(name_of, base_modules()), 'commandes de l’hébergeur', 'plus exécutées au démarrage')
        print('serveur sain : cloud-init inactif, correctif gardé au cas où l’hébergeur le relancerait' if not r.bad and off else 'cloud-init réparé' if not r.bad else 'à ne pas considérer comme réparé : envoyer ces lignes')
        return 1 if r.bad else 0
    modules = base_modules()
    done = os.path.exists(DROPIN)
    if done:
        r.line(True, 'correctif', 'déjà posé')
    else:
        r.line(failed == ['bootcmd'], 'module en échec', f"{', '.join(failed) if failed else 'aucun ou illisible'} (attendu : bootcmd seul)")
        r.line('bootcmd' in map(name_of, modules), 'étapes de cloud-init', f'{len(modules)} lues')
    net = examine(r)
    if action == 'check':
        print('lecture seule terminée : ' + ('ne pas appliquer, envoyer ces lignes' if r.bad else 'rien à faire, sinon verify après redémarrage' if done else 'apply est possible'))
        return 1 if r.bad else 0
    if r.bad:
        print('rien modifié : un point ne correspond pas au cas prévu, envoyer ces lignes', file=sys.stderr)
        return 1
    if done:
        print('rien à faire')
        return 0
    keep = [m for m in modules if name_of(m) != 'bootcmd']
    with open(STATE, 'w', encoding='utf-8', opener=lambda p, f: os.open(p, f, 0o600)) as f:
        json.dump({'boot': boot, 'net': net}, f)
    with open(DROPIN + '.tmp', 'w', encoding='utf-8') as f:
        f.write('# DIG! (#140) : toutes les étapes d’origine sauf « bootcmd » (commandes SSH de l’hébergeur, en échec à chaque démarrage).\n'
                '# Revenir en arrière : supprimer ce fichier, puis redémarrer.\n' + json.dumps({LIST: keep}, indent=1) + '\n')
    os.chmod(DROPIN + '.tmp', 0o644)
    os.replace(DROPIN + '.tmp', DROPIN)
    if base_modules() != keep:
        os.remove(DROPIN)
        print('cloud-init ne lit pas le correctif comme prévu : retiré, rien n’a changé', file=sys.stderr)
        return 1
    print(f'correctif posé ({len(keep)} étapes sur {len(modules)}). L’échec reste affiché jusqu’au redémarrage : sudo reboot, puis verify')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1] if len(sys.argv) == 2 else ''))
