<?php

namespace Tests\Unit;

use Hampel\PrefixTypeAhead\Search\WordMatch;
use Tests\TestCase;

/**
 * Pins the two tables WordMatch shares with Media Category Navigation's class of the same name.
 * A member should get the same matching in both add-ons, so a failure here is not fixed by
 * updating the expected values: it is a change to raise with that add-on first.
 */
class WordMatchTwinTest extends TestCase
{
	public function test_fold_table_is_the_twins(): void
	{
		$this->assertSame(
			[
				'ø' => 'o', 'æ' => 'ae', 'œ' => 'oe', 'ł' => 'l', 'ŀ' => 'l', 'đ' => 'd', 'ð' => 'd',
				'þ' => 'th', 'ß' => 'ss', 'ħ' => 'h', 'ŧ' => 't', 'ŋ' => 'n', 'ĳ' => 'ij', 'ƒ' => 'f',
				'ǥ' => 'g', 'ɨ' => 'i',
			],
			WordMatch::FOLD
		);
	}

	public function test_separators_are_the_twins(): void
	{
		$this->assertSame(
			[' ', '-', '(', '/', '.', ',', ';', "'", "\u{2019}", '"'],
			WordMatch::SEPARATORS
		);
	}

	public function test_fold_lower_cases_then_maps(): void
	{
		$this->assertSame('kobenhavn', WordMatch::fold('København'));
		$this->assertSame('aebeltoft', WordMatch::fold('Æbeltoft'));
		$this->assertSame('strasse', WordMatch::fold('Straße'));
		$this->assertSame('zoológico', WordMatch::fold('Zoológico'), 'decomposing accents are left to the collation');
	}
}
