<?php

namespace Tests\Unit;

use Hampel\PrefixTypeAhead\Listener;
use Tests\TestCase;

/**
 * Holds the hampel_admin_api_redaction declaration to the add-on's own options, so that adding or
 * renaming an option that reads like a credential fails here rather than going stale silently.
 * Neither test needs Hampel/AdminApi.
 */
class SecretsDeclarationTest extends TestCase
{
	/** Options or option.members that read like a credential and are not one, with each reason. */
	private const NOT_SECRETS = [];

	private const CREDENTIAL = '/key|token|secret|password|webhook/i';

	public function test_it_declares_this_add_on_only(): void
	{
		$this->assertSame(['Hampel/PrefixTypeAhead'], array_keys($this->declarations()));
	}

	public function test_every_declared_secret_is_an_option_this_add_on_has(): void
	{
		$optionIds = $this->optionIds();

		$problems = [];
		foreach ($this->declaredOptions() AS $path)
		{
			$parts = explode('.', $path);
			if (!in_array($parts[0], $optionIds, true))
			{
				$problems[] = "{$path}: no such option";
				continue;
			}

			$members = $this->subOptions($parts[0]);
			if (isset($parts[1]) && !in_array($parts[1], $members, true)
				&& !in_array('*', $members, true))
			{
				$problems[] = "{$path}: not a member of {$parts[0]}";
			}
		}

		$this->assertSame([], $problems);
	}

	public function test_an_option_or_member_that_reads_like_a_credential_is_declared_or_decided(): void
	{
		$decided = array_merge(self::NOT_SECRETS, $this->declaredOptions());

		$undecided = [];
		foreach ($this->optionIds() AS $optionId)
		{
			if (in_array($optionId, $decided, true))
			{
				continue;
			}
			if (preg_match(self::CREDENTIAL, $optionId))
			{
				$undecided[] = $optionId;
			}

			foreach ($this->subOptions($optionId) AS $member)
			{
				$path = "{$optionId}.{$member}";
				if (preg_match(self::CREDENTIAL, $member) && !in_array($path, $decided, true))
				{
					$undecided[] = $path;
				}
			}
		}

		$this->assertSame([], $undecided, 'declare each as a secret, or add it to NOT_SECRETS');
	}

	public function test_the_options_are_read_from_output(): void
	{
		$this->assertContains('hampelPrefixTypeAheadThreshold', $this->optionIds());
	}

	/**
	 * @return array<mixed>
	 */
	private function declarations(): array
	{
		$declarations = [];
		Listener::adminApiRedaction($declarations);

		return $declarations;
	}

	/**
	 * This add-on's declaration, or an empty one.
	 *
	 * @return array<mixed>
	 */
	private function declared(): array
	{
		$entry = $this->declarations()['Hampel/PrefixTypeAhead'] ?? [];
		$this->assertIsArray($entry, 'the declaration is not an array');

		return $entry;
	}

	/**
	 * The option ids and option.member paths declared as secrets.
	 *
	 * @return list<string>
	 */
	private function declaredOptions(): array
	{
		$options = $this->declared()['options'] ?? [];
		$this->assertIsArray($options);

		$paths = [];
		foreach ($options AS $path)
		{
			$this->assertIsString($path, 'a declared option is not a string');
			$paths[] = $path;
		}

		return $paths;
	}

	/**
	 * @return list<string>
	 */
	private function optionIds(): array
	{
		$ids = [];
		foreach (glob($this->addOnRoot() . '/_output/options/*.json') ?: [] AS $file)
		{
			if (basename($file) != '_metadata.json')
			{
				$ids[] = basename($file, '.json');
			}
		}

		return $ids;
	}

	/**
	 * The members an array option declares, from its _output/ artifact.
	 *
	 * @return list<string>
	 */
	private function subOptions(string $optionId): array
	{
		$file = $this->addOnRoot() . "/_output/options/{$optionId}.json";
		$contents = file_get_contents($file);
		$this->assertIsString($contents, "{$file} could not be read");

		$option = json_decode($contents, true);
		$this->assertIsArray($option, "{$file} is not a JSON object");

		$members = $option['sub_options'] ?? [];
		$this->assertIsArray($members);

		$names = [];
		foreach ($members AS $member)
		{
			$this->assertIsString($member);
			$names[] = $member;
		}

		return $names;
	}

	private function addOnRoot(): string
	{
		return dirname(__DIR__, 2);
	}
}
