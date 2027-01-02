#!/usr/bin/env bash
# Banc de cloud-init-fix.py (#140) : vraie machine virtuelle Ubuntu 24.04, redémarrée pour de bon, avec une configuration NoCloud fictive qui échoue comme
# celle de l'hébergeur (root réactivé, sshd rechargé trop tôt, mots de passe demandés). Machine GitHub jetable seulement.
#   sudo -E bash deploy/vps/test-cloud-init.sh
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && $EUID == 0 ]] || { echo "banc réservé à une machine GitHub jetable" >&2; exit 2; }
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; W="$(mktemp -d)"; cd "$W"; N=0; SECRET=secret-fictif-4217; FIX="sudo python3 -I Dig/deploy/vps/cloud-init-fix.py"
# « systemctl reload ssh » à ce stade ne rend pas la main (il attend SSH, qui attend cloud-init) : le signal direct, lui, échoue avec le code 1 constaté.
s=0; trap 's=$?; [ $s = 0 ] || { echo "--- console"; tail -60 console.log; }; kill "$(cat vm.pid 2>/dev/null)" 2>/dev/null; exit $s' EXIT
ok() { N=$((N + 1)); echo "ok $N  $*"; }
bad() { echo "ÉCHEC : $*" >&2; exit 1; }
yes() { local w="$1"; shift; "$@" >out.log 2>&1 || { cat out.log; bad "$w"; }; ok "$w"; }
no() { local w="$1"; shift; if "$@" >out.log 2>&1; then cat out.log; bad "$w"; fi; ok "$w"; }
IMG=noble-server-cloudimg-amd64.img; U=https://cloud-images.ubuntu.com/noble/current
curl -fsS --retry 3 -O "$U/$IMG"; curl -fsS --retry 3 -O "$U/SHA256SUMS"; grep " \*$IMG\$" SHA256SUMS | sha256sum -c --quiet
qemu-img create -q -f qcow2 -b "$IMG" -F qcow2 disk.qcow2 12G
ssh-keygen -q -t ed25519 -N '' -f key
cat >user-data <<CFG
#cloud-config
disable_root: false
ssh_pwauth: true
chpasswd: { expire: false, users: [{ name: root, password: $SECRET, type: text }] }
users: [{ name: banc, shell: /bin/bash, sudo: 'ALL=(ALL) NOPASSWD:ALL', ssh_authorized_keys: ['$(cat key.pub)'] }]
bootcmd:
  - sed -i 's/^#*PermitRootLogin.*/PermitRootLogin yes/' /etc/ssh/sshd_config
  - pkill -HUP -x sshd
CFG
cat >network-config <<'CFG'
version: 2
ethernets: { eth0: { match: { macaddress: '52:54:00:12:34:56' }, set-name: eth0, addresses: [10.0.2.15/24], routes: [{ to: default, via: 10.0.2.2 }], nameservers: { addresses: [10.0.2.3] } } }
CFG
start() {   # start <identifiant d'instance> [sans] : « sans » = l'hébergeur ne présente plus son disque de configuration
  local seed=(-drive file=seed.iso,if=virtio,format=raw,readonly=on); [[ "${2:-}" != sans ]] || seed=()
  printf 'instance-id: %s\nlocal-hostname: banc\n' "$1" >meta-data; cloud-localds -N network-config seed.iso user-data meta-data
  qemu-system-x86_64 -enable-kvm -cpu host -smp 4 -m 4096 -display none -daemonize -pidfile vm.pid -serial file:console.log \
    -drive file=disk.qcow2,if=virtio "${seed[@]}" -netdev user,id=n,hostfwd=tcp:127.0.0.1:2222-:22 -device virtio-net-pci,netdev=n,mac=52:54:00:12:34:56
}
vm() { ssh -q -i key -p 2222 -o BatchMode=yes -o ConnectTimeout=5 -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null banc@127.0.0.1 "$@"; }
up() {   # up [ancien démarrage] : attend un nouveau démarrage, cloud-init fini
  for _ in $(seq 90); do B="$(vm cat /proc/sys/kernel/random/boot_id 2>/dev/null || true)"; if [[ -n "$B" && "$B" != "${1:-}" ]]; then vm 'cloud-init status --wait >/dev/null; systemctl is-system-running --wait' >/dev/null || true; return; fi; sleep 2; done
  bad "la machine ne répond plus en SSH"
}
reboot_vm() { local b; b="$(vm cat /proc/sys/kernel/random/boot_id)"; vm sudo systemctl reboot || true; up "$b"; }
hard() { vm 'sudo sshd -T -C user=root,host=x,addr=127.0.0.1' | grep -cE '^(permitrootlogin|passwordauthentication|kbdinteractiveauthentication) no$' | grep -qx 3; }
initfail() { vm systemctl is-failed cloud-init.service; }
chmod 755 "$W"; chmod 666 /dev/kvm; start un; up
yes "premier démarrage : cloud-init en échec, comme chez l'hébergeur" initfail
no "Ubuntu neuf : aucun outil de compilation" vm "command -v make || command -v g++"
tar -C "$ROOT" -cz deploy tools scripts package.json package-lock.json | vm 'mkdir Dig && tar -C Dig -xz'
yes "socle posé" vm 'sudo bash Dig/deploy/vps/install.sh --role production --domain play.example.test --admin-user banc --socle'
reboot_vm
yes "après redémarrage : échec toujours là" initfail
yes "après redémarrage : durcissement SSH effectif malgré l'hébergeur" hard
no "jeu refusé tant que cloud-init est en échec" vm 'sudo bash Dig/deploy/vps/install.sh --role production --domain play.example.test --tls selfsigned'
grep -q 'cloud-init' out.log || bad "refus pour une autre raison"
no "verify refusé avant apply" vm "$FIX verify"
CC=/var/lib/cloud/instance/cloud-config.txt
vm "sudo cp -a $CC /root/cc && sudo sed -i 's/^bootcmd:/bootcmd:\n- ip route add 192.0.2.0\/24 via 10.0.2.2/' $CC"
no "commande réseau de l'hébergeur : correctif refusé" vm "$FIX apply"; grep -q 'réseau, ssh' out.log || { cat out.log; bad "nature non signalée"; }
yes "refus sans rien écrire" vm "! ls /etc/cloud/cloud.cfg.d/99-dig* /var/lib/dig-cloud-init.json 2>/dev/null"
vm "sudo cp -a /root/cc $CC && sudo rm /root/cc"
yes "check : cas reconnu" vm "$FIX check"; cat out.log
if grep -qE "$SECRET|PermitRootLogin yes|sed " out.log; then bad "contenu de l'hébergeur affiché"; fi; ok "aucun contenu de l'hébergeur affiché"
NETB="$(vm 'sudo cat /etc/netplan/*.yaml; ip -o -4 addr show scope global | cut -d" " -f2-7; ip route show default')"
yes "apply" vm "$FIX apply"
yes "erreur non effacée avant le redémarrage" initfail
no "verify exige un redémarrage" vm "$FIX verify"
vm "sudo sed -i 's/^PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config"   # témoin : réécrit si les commandes tournent encore
reboot_vm
yes "verify après redémarrage" vm "$FIX verify"; cat out.log
yes "aucun service en échec" vm 'test -z "$(systemctl --failed --no-legend --plain)"'
yes "commandes de l'hébergeur plus exécutées" vm "sudo grep -q '^PermitRootLogin no' /etc/ssh/sshd_config"
[[ "$NETB" == "$(vm 'sudo cat /etc/netplan/*.yaml; ip -o -4 addr show scope global | cut -d" " -f2-7; ip route show default')" ]] || bad "réseau modifié"; ok "réseau identique octet pour octet"
yes "apply relancé : rien à faire" vm "$FIX apply"
vm "$FIX undo" >/dev/null; reboot_vm
yes "undo : configuration d'origine, l'échec revient" initfail
yes "undo : accès et durcissement intacts" hard
no "session refusée sans page de maintenance" vm "sudo bash Dig/deploy/vps/session.sh $GITHUB_SHA 10:20"
yes "page de maintenance posée" vm 'sudo bash Dig/deploy/vps/install.sh --role production --domain play.example.test --www --maintenance --tls selfsigned'
# Session unique du propriétaire : une commande, redémarrage et suite automatiques
B="$(vm cat /proc/sys/kernel/random/boot_id)"; yes "session : correctif posé, redémarrage programmé" vm "sudo bash Dig/deploy/vps/session.sh $GITHUB_SHA 10:20"; up "$B"
fin() { for _ in $(seq 60); do if vm 'sudo tail -1 /root/dig-session.txt' 2>/dev/null | grep -q '^FIN'; then break; fi; sleep 5; done; vm sudo cat /root/dig-session.txt >session.log; cat session.log; tail -1 session.log | grep -q 'objectifs tenus' && grep -q '3/3 protections' session.log && grep -q 'services en échec : aucun' session.log; }
fin || bad "session incomplète"; ok "session : réparé, mesuré et vérifié sans autre commande"; grep -q 'cloud-init réparé' session.log || bad "vérification absente"
yes "session : rien laissé derrière elle" vm '! ls -d /opt/dig-suite /opt/dig-dev /etc/systemd/system/dig-suite* 2>/dev/null'
B="$(vm cat /proc/sys/kernel/random/boot_id)"; yes "session relancée" vm "sudo bash Dig/deploy/vps/session.sh $GITHUB_SHA 10:20"; sleep 5; fin || bad "seconde session incomplète"; grep -q 'pas de redémarrage' session.log && [[ "$(vm cat /proc/sys/kernel/random/boot_id)" == "$B" ]] || bad "redémarrage non évité"; ok "seconde session complète, sans redémarrage"
yes "verify avec la page de maintenance" vm "$FIX verify"
yes "page neutre servie après redémarrage" vm 'test "$(curl -sk -o /dev/null -w "%{http_code}" --resolve play.example.test:443:127.0.0.1 https://play.example.test/)" = 503'
# Restauration et mesure de charge sur un serveur sans outil de compilation ni module précompilé
GONE='sudo apt-get purge -y -qq make g++ build-essential >/dev/null 2>&1; sudo apt-get autoremove -y -qq >/dev/null 2>&1; ! command -v make'
yes "outils de compilation retirés" vm "$GONE"
no "compilation impossible : restauration en échec" vm 'sudo npm_config_build_from_source=true npm_config_nodedir=/absent bash Dig/deploy/vps/restore-drill.sh'
grep -q 'gyp ERR!' out.log || { cat out.log; bad "diagnostic absent"; }; ok "diagnostic utile affiché"; tail -12 out.log
yes "outils de nouveau retirés" vm "$GONE"
yes "essai de restauration, compilé sur place" vm 'sudo npm_config_build_from_source=true bash Dig/deploy/vps/restore-drill.sh'; tail -1 out.log; grep -q 'restauration réussie' out.log || bad "restauration non confirmée"
yes "outils retirés avant la mesure" vm "$GONE"
yes "mesure de charge, commande du guide, palier court" vm "cd Dig && sudo systemd-run --quiet --wait --unit=dig-banc --working-directory=\"\$PWD\" bash tools/load/bench-vps.sh $GITHUB_SHA 10:20 || { sudo journalctl -u dig-banc -o cat | tail -40; false; }"
vm sudo cat /root/dig-banc.txt
yes "page neutre intacte après la mesure, jeu fictif retiré" vm 'test "$(curl -sk -o /dev/null -w "%{http_code}" --resolve play.example.test:443:127.0.0.1 https://play.example.test/)" = 503 && ! id dig-dev 2>/dev/null && test ! -e /opt/dig-dev'
swap() { local b p; b="$(vm cat /proc/sys/kernel/random/boot_id)"; p="$(cat vm.pid)"; vm sudo poweroff || true; for _ in $(seq 60); do kill -0 "$p" 2>/dev/null || break; sleep 1; done; start "$@"; up "$b"; }
# Cas du VPS le 02/01/2027 : disque de configuration retiré par l'hébergeur, cloud-init désactivé par son générateur
swap un sans
yes "sans disque de l'hébergeur : cloud-init désactivé par son générateur" vm 'cloud-init status --long | grep -q disabled-by-generator'
yes "verify : serveur sain, même réseau, même durcissement" vm "$FIX verify"; cat out.log; grep -q 'serveur sain' out.log || bad "cas non reconnu"
yes "aucun service en échec sans cloud-init" vm 'test -z "$(systemctl --failed --no-legend --plain)"'
vm 'sudo touch /etc/cloud/cloud-init.disabled'; reboot_vm; no "désactivé par un fichier : jamais déclaré sain" vm "$FIX verify"; grep -q 'par un fichier' out.log || { cat out.log; bad "raison non signalée"; }; vm 'sudo rm /etc/cloud/cloud-init.disabled'
# Pire cas : l'hébergeur renouvelle l'identité de la machine, cloud-init rejoue tout (mots de passe et root demandés)
swap deux
yes "nouvelle identité : cloud-init a bien tout rejoué" vm 'sudo test -d /var/lib/cloud/instances/deux && sudo grep -qi "^PasswordAuthentication yes" /etc/ssh/sshd_config.d/50-cloud-init.conf'
yes "nouvelle identité : durcissement SSH toujours effectif" hard
yes "nouvelle identité : aucun échec" vm 'test -z "$(systemctl --failed --no-legend --plain)"'
echo "BANC CLOUD-INIT : $N/$N"
