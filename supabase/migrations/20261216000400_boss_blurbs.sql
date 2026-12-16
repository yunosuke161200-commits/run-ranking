-- ご当地ボスの説明文を決定版の名前に合わせる（naming/gotochi-boss-names.md）
update public.bosses set blurb = '代々木の名のもとになった、森で一番古いもみの木。はじめての人にもやさしい入門ボス。' where id = 'yoyogi';
update public.bosses set blurb = '砲台の跡に住みついた大ガニ。はさみは大砲の形。' where id = 'odaiba';
update public.bosses set blurb = '材木の町に住む天狗。丸太の上でも転ばない、バランスの達人。' where id = 'kiba';
