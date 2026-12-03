<?php

namespace App\Support;

/**
 * How someone can be paid back when settling up, and the "Pay with…" options shown to the person
 * who owes them. Merrymile never moves money: it opens the service with the details filled in
 * where the service has a known link format, and otherwise shows the details to copy.
 */
class PaymentHandles
{
    // key => [label, what to type, pattern for the cleaned value]
    public const KINDS = [
        'venmo' => ['Venmo', 'Venmo username, e.g. @alex-morgan', '/^[A-Za-z0-9_-]{5,30}$/'],
        'paypal' => ['PayPal', 'PayPal.Me name, e.g. alexmorgan', '/^[A-Za-z0-9]{1,20}$/'],
        'zelle' => ['Zelle', 'Email or US phone number registered with Zelle', null],
        'cashapp' => ['Cash App', '$Cashtag, e.g. $alexm', '/^[A-Za-z][A-Za-z0-9_]{0,19}$/'],
        'revolut' => ['Revolut', 'Revolut @username', '/^[A-Za-z0-9._-]{3,30}$/'],
        'wise' => ['Wise', 'Wisetag, e.g. @alexm', '/^[A-Za-z0-9._-]{3,30}$/'],
    ];

    /**
     * Clean what someone typed (strip @, $, paypal.me/ and spaces). Returns null when empty and
     * false when it does not look right for that service.
     */
    public static function clean(string $kind, ?string $value): string|false|null
    {
        $v = trim((string) $value);
        if ($v === '') {
            return null;
        }
        if ($kind === 'zelle') {
            if (filter_var($v, FILTER_VALIDATE_EMAIL)) {
                return mb_strtolower($v);
            }
            $digits = preg_replace('/\D/', '', $v);
            if (strlen($digits) === 11 && str_starts_with($digits, '1')) {
                $digits = substr($digits, 1);
            }

            return strlen($digits) === 10 ? sprintf('(%s) %s-%s', substr($digits, 0, 3), substr($digits, 3, 3), substr($digits, 6)) : false;
        }
        $v = preg_replace('#^(https?://)?(www\.)?(paypal\.me|venmo\.com|cash\.app|revolut\.me|wise\.com/pay/me)/#i', '', $v);
        $v = ltrim(rtrim($v, '/'), '@$');

        return preg_match(self::KINDS[$kind][2], $v) ? $v : false;
    }

    /**
     * The ways to pay one person a given amount: a link that opens the service ready to pay, or
     * details to copy. Amounts are in cents.
     *
     * @return array<int, array{kind:string, label:string, url:?string, handle:string, amount:string, prefilled:bool}>
     */
    public static function options(?array $handles, int $cents, string $note): array
    {
        $amount = Expenses::dollars($cents);
        $out = [];
        foreach (self::KINDS as $kind => [$label]) {
            $h = $handles[$kind] ?? null;
            if (! $h) {
                continue;
            }
            [$url, $prefilled, $shown] = match ($kind) {
                // venmo.com/<user>?txn=pay&amount=&note= opens Venmo with everything filled in.
                'venmo' => ['https://venmo.com/'.rawurlencode($h).'?'.http_build_query(['txn' => 'pay', 'amount' => $amount, 'note' => $note]), true, '@'.$h],
                // paypal.me/<name>/<amount>USD is PayPal's documented format.
                'paypal' => ['https://paypal.me/'.rawurlencode($h).'/'.$amount.'USD', true, 'paypal.me/'.$h],
                // No documented way to fill in the amount: open the page, copy the amount.
                'cashapp' => ['https://cash.app/$'.rawurlencode($h), false, '$'.$h],
                'revolut' => ['https://revolut.me/'.rawurlencode($h), false, '@'.$h],
                // No public link: copy the details into the app or bank.
                'wise' => [null, false, '@'.$h],
                'zelle' => [null, false, $h],
            };
            $out[] = ['kind' => $kind, 'label' => $label, 'url' => $url, 'handle' => $shown, 'amount' => $amount, 'prefilled' => $prefilled];
        }

        return $out;
    }
}
