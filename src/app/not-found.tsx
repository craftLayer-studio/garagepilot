import { Button } from "@astryxdesign/core/Button";
import { Center } from "@astryxdesign/core/Center";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";

export default function NotFound() {
  return (
    <Center>
      <VStack gap={3} padding={6} hAlign="center">
        <Heading level={1}>Page not found</Heading>
        <Text color="secondary">The link may be wrong or the job card no longer exists.</Text>
        <Button label="Go home" href="/" />
      </VStack>
    </Center>
  );
}
